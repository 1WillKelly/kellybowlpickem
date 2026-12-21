import { router, publicProcedure } from "../trpc";
import { refreshLiveScoresIfStale } from "server/sync/live-scores";
import { getSeason } from "server/sync/season";
import { z } from "zod";
import { getPicksDeadline } from "server/picks-deadline";

export const picksRouter = router({
  participantPicks: publicProcedure
    .input(
      z.object({
        participantId: z.string(),
      })
    )
    .query(async ({ ctx, input }) => {
      const season = await getSeason();
      await refreshLiveScoresIfStale(season);
      const participant = await ctx.prisma.participant.findUniqueOrThrow({
        where: {
          id: input.participantId,
        },
        select: {
          name: true,
        },
      });
      // Picks stay private until the deadline (see participantsWithScores).
      const deadline = await getPicksDeadline(season);
      const hidden = !deadline.public;

      const picks = await ctx.prisma.participantPick.findMany({
        orderBy: {
          matchup: {
            startDate: "asc",
          },
        },
        where: {
          seasonId: season.id,
          participantId: input.participantId,
        },
        include: {
          team: true,
          matchup: {
            include: {
              homeTeam: true,
              awayTeam: true,
            },
          },
        },
      });

      const championshipPick =
        await ctx.prisma.participantChampionshipPick.findMany({
          where: {
            seasonId: season.id,
            participantId: input.participantId,
          },
          include: {
            team: true,
          },
        });

      return {
        season,
        championshipPick: hidden ? [] : championshipPick,
        participant,
        picks: hidden ? [] : picks,
        picksHidden: hidden,
        picksDeadline: deadline.deadline,
      };
    }),
});
