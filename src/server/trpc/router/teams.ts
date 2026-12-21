import { router, publicProcedure } from "../trpc";
import { getSeason } from "server/sync/season";
import { getPicksDeadline } from "server/picks-deadline";

export const teamsRouter = router({
  teamSummary: publicProcedure.query(async ({ ctx }) => {
    const season = await getSeason();
    const teams = await ctx.prisma.participantTeam.findMany({
      include: {
        members: {
          include: {
            participant: {
              include: {
                seasonScores: {
                  where: { seasonId: season.id },
                },
              },
            },
          },
        },
      },
    });
    // Team totals are derived from members' picks: hide until picks are public.
    const { public: picksPublic, deadline } = await getPicksDeadline(season);
    return {
      picksHidden: !picksPublic,
      picksDeadline: deadline,
      teams: teams.map((t) => ({
        ...t,
        members: t.members.map((m) => ({
          ...m,
          // Remove email from returned data. Can't use `include` and `select`
          // on prisma sub-queries :(
          participant: {
            id: m.participant.id,
            seasonScores: picksPublic ? m.participant.seasonScores : [],
          },
        })),
      })),
      season,
    };
  }),
});
