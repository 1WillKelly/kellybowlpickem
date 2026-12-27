import { router, publicProcedure } from "../trpc";
import { refreshLiveScoresIfStale } from "server/sync/live-scores";
import { getSeason } from "server/sync/season";
import { z } from "zod";
import { type Prisma } from "@prisma/client";
import { getPicksDeadline } from "server/picks-deadline";
import { playoffRound } from "utils/playoff";
import { BRACKET_SLOTS } from "utils/bracket";
import { livePickPoints } from "utils/live";
import { buildSchedule } from "utils/schedule";
import { type OverallRank, overallRanks } from "utils/standings";
import { type PrismaClient } from "@prisma/client";

/** Anyone with a pick this season, so past seasons' players don't count. */
const playingIn = (seasonId: string): Prisma.ParticipantWhereInput => ({
  OR: [
    { picks: { some: { matchup: { seasonId } } } },
    { bracketPicks: { some: { seasonId } } },
    { championshipPick: { some: { seasonId } } },
  ],
});

/** Places in the full standings, for a page that lists only some players. */
const loadOverallRanks = async (
  prisma: PrismaClient,
  seasonId: string
): Promise<Map<string, OverallRank>> => {
  const players = await prisma.participant.findMany({
    where: playingIn(seasonId),
    select: {
      id: true,
      name: true,
      seasonScores: {
        where: { seasonId },
        select: { points: true, possiblePoints: true },
      },
      // Only games in progress can add live points
      picks: {
        where: { seasonId, settled: false, matchup: { liveState: "in" } },
        select: {
          teamId: true,
          matchup: {
            select: {
              homeTeamId: true,
              awayTeamId: true,
              homePointValue: true,
              awayPointValue: true,
              liveState: true,
              completed: true,
              homeScore: true,
              awayScore: true,
            },
          },
        },
      },
    },
  });
  return overallRanks(
    players.map((p) => ({
      id: p.id,
      name: p.name,
      points: p.seasonScores[0]?.points,
      possibleTotal: p.seasonScores[0]?.possiblePoints,
      livePoints: p.picks.reduce(
        (sum, pick) => sum + livePickPoints(pick.teamId, pick.matchup),
        0
      ),
    }))
  );
};

export const participantsRouter = router({
  participants: publicProcedure.query(async ({ ctx }) => {
    const season = await getSeason();
    const participants = await ctx.prisma.participant.findMany({
      where: {
        picks: {
          some: {
            matchup: {
              seasonId: season.id,
            },
          },
        },
      },
    });
    return participants.map((p) => ({
      ...p,
      email: undefined,
    }));
  }),
  participantsWithScores: publicProcedure
    .input(
      z.object({
        participantIds: z.string().array().optional(),
      })
    )
    .query(async ({ input, ctx }) => {
      const season = await getSeason();
      await refreshLiveScoresIfStale(season);
      // A named list (a team or standings group) shows everyone on it. The
      // main standings show only people playing this season.
      const whereClause: { where: Prisma.ParticipantWhereInput } =
        input.participantIds
          ? {
              where: {
                id: {
                  in: input.participantIds,
                },
              },
            }
          : { where: playingIn(season.id) };

      const upcomingGames = await ctx.prisma.footballMatchup.findMany({
        where: {
          seasonId: season.id,
          completed: false,
        },
        include: {
          homeTeam: {
            select: { name: true, apiId: true, logo: true, abbreviation: true },
          },
          awayTeam: {
            select: { name: true, apiId: true, logo: true, abbreviation: true },
          },
        },
        take: 3,
        orderBy: {
          startDate: "asc",
        },
      });
      // For the scoreboard: today's games, and the next day with games.
      const now = new Date();
      const team = {
        select: { name: true, apiId: true, logo: true, abbreviation: true },
      };
      const schedule = buildSchedule(
        await ctx.prisma.footballMatchup.findMany({
          where: {
            seasonId: season.id,
            startDate: { gte: new Date(now.getTime() - 36 * 60 * 60 * 1000) },
          },
          select: {
            id: true,
            name: true,
            startDate: true,
            isChampionship: true,
            completed: true,
            homeScore: true,
            awayScore: true,
            liveState: true,
            liveDetail: true,
            tvChannel: true,
            homeTeam: team,
            awayTeam: team,
          },
        }),
        now
      );
      const participants = await ctx.prisma.participant.findMany({
        ...whereClause,
        include: {
          seasonScores: {
            where: {
              seasonId: season.id,
            },
          },
          picks: {
            where: {
              seasonId: season.id,
            },
            orderBy: {
              matchup: {
                startDate: "asc",
              },
            },
            include: {
              team: {
                select: {
                  name: true,
                  logo: true,
                  apiId: true,
                },
              },
              matchup: {
                select: {
                  startDate: true,
                  homeTeamId: true,
                  awayTeamId: true,
                  homePointValue: true,
                  awayPointValue: true,
                  liveState: true,
                  completed: true,
                  homeScore: true,
                  awayScore: true,
                },
              },
            },
          },
        },
      });
      const upcomingGameIds = new Set(upcomingGames.map((g) => g.id));
      // Nobody's picks leave the server until the deadline passes, so they
      // can't be copied. This is the only place they're filtered: don't rely
      // on the UI to hide them.
      const deadline = await getPicksDeadline(season);
      if (!deadline.public) {
        // Progress counts only: no picks and no scores (potential points
        // are derived from picks).
        const [bowlGames, bracketCounts, champions] = await Promise.all([
          ctx.prisma.footballMatchup.findMany({
            where: { seasonId: season.id },
            select: { id: true, name: true, isChampionship: true },
          }),
          ctx.prisma.participantBracketPick.groupBy({
            by: ["participantId"],
            where: { seasonId: season.id },
            _count: { _all: true },
          }),
          ctx.prisma.participantChampionshipPick.findMany({
            where: { seasonId: season.id },
            select: { participantId: true },
          }),
        ]);
        const bowlIds = new Set(
          bowlGames.filter((g) => playoffRound(g) === null).map((g) => g.id)
        );
        const bracketByParticipant = new Map(
          bracketCounts.map((c) => [c.participantId, c._count._all])
        );
        const hasChampion = new Set(champions.map((c) => c.participantId));
        const picksTotal = bowlIds.size + BRACKET_SLOTS.length;
        return {
          participants: participants.map((p) => ({
            ...p,
            email: undefined,
            seasonScores: [] as typeof p.seasonScores,
            picks: [] as typeof p.picks,
            upcomingPicks: [] as typeof p.picks,
            completedPicks: [] as typeof p.picks,
            livePoints: 0,
            overallRank: undefined as OverallRank | undefined,
            picksMade:
              p.picks.filter((pick) => bowlIds.has(pick.matchupId)).length +
              (bracketByParticipant.get(p.id) ?? 0) +
              (hasChampion.has(p.id) ? 1 : 0),
          })),
          picksTotal,
          upcomingGames,
          schedule,
          picksHidden: true,
          picksDeadline: deadline.deadline,
        };
      }
      const ranks = input.participantIds
        ? await loadOverallRanks(ctx.prisma, season.id)
        : null;
      return {
        // Strip out email so we don't leak it to the frontend
        participants: participants.map((p) => ({
          ...p,
          email: undefined,
          upcomingPicks: p.picks.filter(
            (pick) => !pick.settled && upcomingGameIds.has(pick.matchupId)
          ),
          completedPicks: p.picks.filter((pick) => pick.settled),
          picksMade: undefined as number | undefined,
          // Only for a named list; the main standings are already in order.
          // Missing for someone who isn't playing this season.
          overallRank: ranks?.get(p.id),
          // Points from games in progress if they ended now ("if scores hold")
          livePoints: p.picks.reduce(
            (sum, pick) =>
              pick.settled
                ? sum
                : sum + livePickPoints(pick.teamId, pick.matchup),
            0
          ),
        })),
        picksTotal: undefined as number | undefined,
        upcomingGames,
        schedule,
        picksHidden: false,
        picksDeadline: deadline.deadline,
      };
    }),
});
