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

      // Any team playing this postseason can be picked to win it all.
      const teamsById = new Map(
        games.flatMap((g) => [
          [g.homeTeam.id, g.homeTeam],
          [g.awayTeam.id, g.awayTeam],
        ])
      );
      const championshipOptions = [...teamsById.values()].sort((a, b) =>
        a.name.localeCompare(b.name)
      );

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
            locked: isGameLocked(g, kickoff, now),
          })),
        picks: Object.fromEntries(picks.map((p) => [p.matchupId, p.teamId])),
        championship: {
          options: championshipOptions,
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
      const validTeam = games.some(
        (g) => g.homeTeamId === input.teamId || g.awayTeamId === input.teamId
      );
      if (!validTeam) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "That team isn't in this postseason",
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
