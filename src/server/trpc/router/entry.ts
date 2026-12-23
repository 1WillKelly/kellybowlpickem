import { TRPCError } from "@trpc/server";
import { refreshLiveScoresIfStale } from "server/sync/live-scores";
import { z } from "zod";
import {
  createEntryToken,
  normalizeEmail,
  verifyEntryToken,
} from "server/entry-token";
import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { playoffRound } from "utils/playoff";
import {
  BRACKET_SLOTS,
  type BracketSlot,
  prunePicks,
  slotTeams,
} from "utils/bracket";
import { getBracketState, getParticipantBracket } from "server/sync/bracket";
import { getPicksDeadline, isGameLocked } from "server/picks-deadline";
import { getRoundPoints, roundPointsFor } from "server/round-points";
import { router, publicProcedure } from "../trpc";

/**
 * Self-service picks: identify by email (no account), then pick bowls live.
 */

const participantIdFromToken = (token: string): string => {
  const participantId = verifyEntryToken(token);
  if (!participantId) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Your session expired. Enter your email again.",
    });
  }
  return participantId;
};

const seasonGames = async (seasonId: string) =>
  prisma.footballMatchup.findMany({
    where: { seasonId },
    orderBy: { startDate: "asc" },
    include: { homeTeam: true, awayTeam: true },
  });

export const entryRouter = router({
  /** Whether picks are still open, for showing or hiding "Make picks" links. */
  status: publicProcedure.query(async () => {
    const season = await getSeason();
    const deadline = await getPicksDeadline({
      ...season,
      bracketLocksAt: season.bracketLocksAt ?? null,
    });
    return { picksOpen: !deadline.locked, deadline: deadline.deadline };
  }),
  /**
   * Find or create a participant by email. A name is only required the first
   * time we see an email.
   */
  identify: publicProcedure
    .input(
      z.object({
        email: z.string().trim().email(),
        name: z.string().trim().min(1).max(60).optional(),
      })
    )
    .mutation(async ({ input }) => {
      const email = normalizeEmail(input.email);
      let participant = await prisma.participant.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      });

      if (!participant) {
        if (!input.name) {
          return { status: "needs-name" as const };
        }
        participant = await prisma.participant.create({
          data: { email, name: input.name },
        });
      }

      return {
        status: "ok" as const,
        token: createEntryToken(participant.id),
        participant: { id: participant.id, name: participant.name },
      };
    }),

  myEntry: publicProcedure
    .input(z.object({ token: z.string() }))
    .query(async ({ input }) => {
      const participantId = participantIdFromToken(input.token);
      const participant = await prisma.participant.findUnique({
        where: { id: participantId },
        select: { id: true, name: true, email: true },
      });
      if (!participant) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "We couldn't find your entry. Enter your email again.",
        });
      }

      const season = await getSeason();
      await refreshLiveScoresIfStale(season);
      const games = await seasonGames(season.id);
      const now = new Date();

      const [picks, bracketPicks, bracket] = await Promise.all([
        prisma.participantPick.findMany({
          where: { participantId, seasonId: season.id },
          select: { matchupId: true, teamId: true },
        }),
        getParticipantBracket(participantId, season.id),
        getBracketState(season, now),
      ]);

      // Results for bracket slots whose real game has been played.
      const results: Partial<
        Record<BracketSlot, { winnerTeamId: string; teamIds: string[] }>
      > = {};
      const eliminated = new Set<string>();
      for (const m of bracket.playoffMatchups) {
        if (!m.completed || m.homeScore === null || m.awayScore === null) {
          continue;
        }
        const homeWon = m.homeScore > m.awayScore;
        eliminated.add(homeWon ? m.awayTeamId : m.homeTeamId);
        if (m.slot) {
          results[m.slot] = {
            winnerTeamId: homeWon ? m.homeTeamId : m.awayTeamId,
            teamIds: [m.homeTeamId, m.awayTeamId],
          };
        }
      }

      // Points per team for bracket slots whose real game is set. First
      // round: entered on the real games, like any bowl. Quarterfinals and
      // semifinals: the Bracket page settings (the games follow them).
      const roundPoints = getRoundPoints(season);
      const slotPoints: Partial<Record<BracketSlot, Record<string, number>>> =
        {};
      for (const m of bracket.playoffMatchups) {
        if (!m.slot || m.slot === "F") continue;
        const points: Record<string, number> = {};
        for (const [teamId, value] of [
          [m.homeTeamId, m.homePointValue],
          [m.awayTeamId, m.awayPointValue],
        ] as const) {
          const v =
            roundPointsFor(roundPoints, m.slot, teamId, bracket.seeds) ?? value;
          if (v !== null) points[teamId] = v;
        }
        slotPoints[m.slot] = points;
      }

      return {
        season: { displayName: season.displayName },
        deadline: {
          at: bracket.deadline.deadline,
          locked: bracket.deadline.locked,
        },
        participant: {
          id: participant.id,
          name: participant.name,
          email: participant.email,
        },
        // Bowl games are picked one by one; playoff games come from the bracket.
        games: games
          .filter((g) => playoffRound(g) === null)
          .map((g) => ({
            id: g.id,
            name: g.name,
            startDate: g.startDate,
            tvChannel: g.tvChannel,
            homeSpread: g.homeSpread,
            liveState: g.liveState,
            liveDetail: g.liveDetail,
            homeRecord: g.homeRecord,
            awayRecord: g.awayRecord,
            homeTeam: g.homeTeam,
            awayTeam: g.awayTeam,
            homePointValue: g.homePointValue,
            awayPointValue: g.awayPointValue,
            completed: g.completed,
            homeScore: g.homeScore,
            awayScore: g.awayScore,
            locked: isGameLocked(g, bracket.deadline, now),
          })),
        picks: Object.fromEntries(picks.map((p) => [p.matchupId, p.teamId])),
        bracket: {
          ready: bracket.ready,
          lockAt: bracket.lockAt,
          locked: bracket.locked,
          seeds: bracket.seededTeams,
          picks: bracketPicks,
          results,
          points: slotPoints,
          // Points for slots whose real game isn't set yet
          roundPoints: {
            semifinal: roundPoints.semifinal,
            quarterfinals: roundPoints.quarterfinals.map((q) => ({
              slot: q.slot,
              byeTeamId: bracket.seeds[q.byeSeed] ?? null,
              bye: q.bye,
              challenger: q.challenger,
            })),
          },
          eliminated: [...eliminated],
        },
      };
    }),

  savePick: publicProcedure
    .input(
      z.object({
        token: z.string(),
        matchupId: z.string(),
        teamId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      const participantId = participantIdFromToken(input.token);
      const season = await getSeason();
      const game = await prisma.footballMatchup.findFirst({
        where: { id: input.matchupId, seasonId: season.id },
      });
      if (!game) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Game not found" });
      }
      if (game.isChampionship || playoffRound(game) !== null) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Playoff games are picked in your bracket",
        });
      }
      if (
        input.teamId !== game.homeTeamId &&
        input.teamId !== game.awayTeamId
      ) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That team isn't playing in this game",
        });
      }
      const deadline = await getPicksDeadline(season);
      if (deadline.locked) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Picks are locked: the deadline has passed",
        });
      }
      if (isGameLocked(game, deadline)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: `${game.name ?? "This game"} has already kicked off`,
        });
      }

      await prisma.participantPick.upsert({
        where: {
          participantId_matchupId: { participantId, matchupId: game.id },
        },
        create: {
          participantId,
          matchupId: game.id,
          seasonId: season.id,
          teamId: input.teamId,
        },
        update: { teamId: input.teamId },
      });
      return { ok: true };
    }),

  /**
   * Pick the winner of one bracket slot. Later picks that depended on a
   * different team are cleared (and reported back).
   */
  saveBracketPick: publicProcedure
    .input(
      z.object({
        token: z.string(),
        slot: z.enum(BRACKET_SLOTS as [BracketSlot, ...BracketSlot[]]),
        teamId: z.string(),
      })
    )
    .mutation(async ({ input }) => {
      const participantId = participantIdFromToken(input.token);
      const season = await getSeason();
      const state = await getBracketState(season);
      if (!state.ready) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "The bracket opens once the playoff seeds are set",
        });
      }
      if (state.locked) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Picks are locked: the deadline has passed",
        });
      }

      const current = await getParticipantBracket(participantId, season.id);
      if (!slotTeams(input.slot, state.seeds, current).includes(input.teamId)) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Pick the earlier rounds first",
        });
      }

      const { picks, removed } = prunePicks(state.seeds, {
        ...current,
        [input.slot]: input.teamId,
      });

      const seasonId = season.id;
      await prisma.$transaction([
        input.slot === "F"
          ? prisma.participantChampionshipPick.upsert({
              where: { participantId_seasonId: { participantId, seasonId } },
              create: { participantId, seasonId, teamId: input.teamId },
              update: { teamId: input.teamId },
            })
          : prisma.participantBracketPick.upsert({
              where: {
                participantId_seasonId_slot: {
                  participantId,
                  seasonId,
                  slot: input.slot,
                },
              },
              create: {
                participantId,
                seasonId,
                slot: input.slot,
                teamId: input.teamId,
              },
              update: { teamId: input.teamId },
            }),
        prisma.participantBracketPick.deleteMany({
          where: {
            participantId,
            seasonId,
            slot: { in: removed.filter((s) => s !== "F") },
          },
        }),
        prisma.participantChampionshipPick.deleteMany({
          where: removed.includes("F")
            ? { participantId, seasonId }
            : { id: "__none__" },
        }),
      ]);

      return { picks, removed };
    }),
});
