import { router, publicProcedure } from "../trpc";
import { refreshLiveScoresIfStale } from "server/sync/live-scores";
import { getSeason } from "server/sync/season";
import { z } from "zod";
import { type Prisma } from "@prisma/client";
import { getPicksDeadline } from "server/picks-deadline";
import { playoffRound } from "utils/playoff";
import { BRACKET_SLOTS } from "utils/bracket";
import { isLive, livePickPoints } from "utils/live";
import { pickUpNext } from "utils/up-next";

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
      // A named list (a standings group) shows everyone on it. The main
      // standings show only people playing this season: anyone with a pick
      // in it, so past seasons' players don't clutter the list.
      const whereClause: { where: Prisma.ParticipantWhereInput } =
        input.participantIds
          ? {
              where: {
                id: {
                  in: input.participantIds,
                },
              },
            }
          : {
              where: {
                OR: [
                  { picks: { some: { matchup: { seasonId: season.id } } } },
                  { bracketPicks: { some: { seasonId: season.id } } },
                  { championshipPick: { some: { seasonId: season.id } } },
                ],
              },
            };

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
      // For the "up next" strip: games not started yet (a few hours of
      // leeway for a kickoff ESPN hasn't flagged), soonest first.
      const now = new Date();
      const notStarted = await ctx.prisma.footballMatchup.findMany({
        where: {
          seasonId: season.id,
          completed: false,
          startDate: { gte: new Date(now.getTime() - 3 * 60 * 60 * 1000) },
          OR: [{ liveState: null }, { liveState: { not: "in" } }],
        },
        select: {
          id: true,
          name: true,
          startDate: true,
          isChampionship: true,
          homeTeam: { select: { name: true } },
          awayTeam: { select: { name: true } },
        },
        orderBy: { startDate: "asc" },
        take: 20,
      });
      const upNext = pickUpNext(
        notStarted,
        upcomingGames.some((g) => isLive(g)),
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
            picksMade:
              p.picks.filter((pick) => bowlIds.has(pick.matchupId)).length +
              (bracketByParticipant.get(p.id) ?? 0) +
              (hasChampion.has(p.id) ? 1 : 0),
          })),
          picksTotal,
          upcomingGames,
          upNext,
          picksHidden: true,
          picksDeadline: deadline.deadline,
        };
      }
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
        upNext,
        picksHidden: false,
        picksDeadline: deadline.deadline,
      };
    }),
});
