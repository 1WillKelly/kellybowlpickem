import { TRPCError } from "@trpc/server";
import { type FootballMatchup } from "@prisma/client";
import { z } from "zod";
import { PICK_LOCK_MODE } from "server/constants/season-config";
import {
  createEntryToken,
  normalizeEmail,
  verifyEntryToken,
} from "server/entry-token";
import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { playoffRound } from "utils/playoff";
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

const firstKickoff = (games: readonly Pick<FootballMatchup, "startDate">[]) =>
  games.reduce<Date | null>(
    (min, g) => (min === null || g.startDate < min ? g.startDate : min),
    null
  );

export const isGameLocked = (
  game: Pick<FootballMatchup, "startDate">,
  seasonFirstKickoff: Date | null,
  now: Date = new Date()
): boolean => {
  if (PICK_LOCK_MODE === "first-kickoff" && seasonFirstKickoff) {
    return now >= seasonFirstKickoff;
  }
  return now >= game.startDate;
};

const seasonGames = async (seasonId: string) =>
  prisma.footballMatchup.findMany({
    where: { seasonId },
    orderBy: { startDate: "asc" },
    include: { homeTeam: true, awayTeam: true },
  });

type GameWithTeams = Awaited<ReturnType<typeof seasonGames>>[number];

/**
 * Teams that can be picked as national champion. Playoff teams come first.
 * Once all 12 playoff teams are known only they are offered; before that
 * (CFBD may not list bye teams' quarterfinals yet, or placeholder data) every
 * postseason team is offered so nobody is blocked from picking a top seed.
 */
export const championOptions = (games: readonly GameWithTeams[]) => {
  const playoffGames = games.filter((g) => playoffRound(g) !== null);
  const playoffTeamIds = new Set(
    playoffGames
      .filter((g) => playoffRound(g) !== "championship")
      .flatMap((g) => [g.homeTeamId, g.awayTeamId])
  );
  const fullFieldKnown = playoffTeamIds.size >= 12;
  // Title-game teams always also played a semifinal, so skipping the title
  // game only drops placeholder teams that exist nowhere else.
  const teams = new Map(
    games
      .filter((g) => playoffRound(g) !== "championship")
      .flatMap((g) => [
        [g.homeTeam.id, g.homeTeam],
        [g.awayTeam.id, g.awayTeam],
      ])
  );
  // A team that lost any completed playoff game is out.
  const eliminated = new Set(
    playoffGames
      .filter(
        (g) => g.completed && g.homeScore !== null && g.awayScore !== null
      )
      .map((g) =>
        (g.homeScore ?? 0) > (g.awayScore ?? 0) ? g.awayTeamId : g.homeTeamId
      )
  );
  return [...teams.values()]
    .map((team) => ({
      ...team,
      inPlayoff: playoffTeamIds.has(team.id),
      eliminated: eliminated.has(team.id),
    }))
    .filter((team) => !fullFieldKnown || team.inPlayoff)
    .sort(
      (a, b) =>
        Number(b.inPlayoff) - Number(a.inPlayoff) ||
        a.name.localeCompare(b.name)
    );
};

export const entryRouter = router({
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
      const games = await seasonGames(season.id);
      const kickoff = firstKickoff(games);
      const now = new Date();

      const [picks, championshipPick] = await Promise.all([
        prisma.participantPick.findMany({
          where: { participantId, seasonId: season.id },
          select: { matchupId: true, teamId: true },
        }),
        prisma.participantChampionshipPick.findUnique({
          where: {
            participantId_seasonId: { participantId, seasonId: season.id },
          },
          select: { teamId: true },
        }),
      ]);

      const titleGame = games.find((g) => playoffRound(g) === "championship");

      return {
        season: { displayName: season.displayName },
        participant: {
          id: participant.id,
          name: participant.name,
          email: participant.email,
        },
        games: games
          .filter((g) => !g.isChampionship)
          .map((g) => ({
            id: g.id,
            name: g.name,
            startDate: g.startDate,
            tvChannel: g.tvChannel,
            homeTeam: g.homeTeam,
            awayTeam: g.awayTeam,
            homePointValue: g.homePointValue,
            awayPointValue: g.awayPointValue,
            completed: g.completed,
            homeScore: g.homeScore,
            awayScore: g.awayScore,
            round: playoffRound(g),
            locked: isGameLocked(g, kickoff, now),
          })),
        picks: Object.fromEntries(picks.map((p) => [p.matchupId, p.teamId])),
        championship: {
          options: championOptions(games),
          titleGame: titleGame
            ? {
                startDate: titleGame.startDate,
                homeTeam: titleGame.homeTeam,
                awayTeam: titleGame.awayTeam,
              }
            : null,
          teamId: championshipPick?.teamId ?? null,
          locked: kickoff !== null && now >= kickoff,
          locksAt: kickoff,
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
      if (!game || game.isChampionship) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Game not found" });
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
      const kickoff =
        PICK_LOCK_MODE === "first-kickoff"
          ? firstKickoff(await seasonGames(season.id))
          : null;
      if (isGameLocked(game, kickoff)) {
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

  saveChampionshipPick: publicProcedure
    .input(z.object({ token: z.string(), teamId: z.string() }))
    .mutation(async ({ input }) => {
      const participantId = participantIdFromToken(input.token);
      const season = await getSeason();
      const games = await seasonGames(season.id);
      const kickoff = firstKickoff(games);
      if (kickoff && new Date() >= kickoff) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Championship picks locked when the first bowl kicked off",
        });
      }
      const validTeam = championOptions(games).some(
        (t) => t.id === input.teamId
      );
      if (!validTeam) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That team isn't in the playoff",
        });
      }

      await prisma.participantChampionshipPick.upsert({
        where: {
          participantId_seasonId: { participantId, seasonId: season.id },
        },
        create: { participantId, seasonId: season.id, teamId: input.teamId },
        update: { teamId: input.teamId },
      });
      return { ok: true };
    }),
});
