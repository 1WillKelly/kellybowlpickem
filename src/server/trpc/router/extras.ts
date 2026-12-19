import { z } from "zod";
import { verifyEntryToken } from "server/entry-token";
import { loadSimInput, seasonParticipants } from "server/odds/load";
import { simulate } from "server/odds/simulate";
import { buildReplay } from "server/replay";
import { getSeason } from "server/sync/season";
import { refreshLiveScoresIfStale } from "server/sync/live-scores";
import { router, adminProcedure } from "../trpc";

/**
 * Fun extras: win odds and the standings replay. Admin-only while we try
 * them out. Before opening them up, check picks are public
 * (getPicksDeadline(...).public): both reveal everyone's picks.
 */
const input = z.object({ token: z.string().optional() }).optional();

const meFrom = (token?: string) => (token ? verifyEntryToken(token) : null);

export const extrasRouter = router({
  odds: adminProcedure.input(input).query(async ({ input }) => {
    const season = await getSeason();
    await refreshLiveScoresIfStale(season);
    const sim = await loadSimInput(season);
    const result = simulate(sim, { simulations: 10000 });
    return { ...result, meId: meFrom(input?.token) };
  }),

  replay: adminProcedure.input(input).query(async ({ ctx, input }) => {
    const season = await getSeason();
    const [games, people, picks] = await Promise.all([
      ctx.prisma.footballMatchup.findMany({
        where: {
          seasonId: season.id,
          completed: true,
          homeScore: { not: null },
          awayScore: { not: null },
        },
        include: {
          homeTeam: { select: { name: true } },
          awayTeam: { select: { name: true } },
        },
      }),
      seasonParticipants(season.id),
      ctx.prisma.participantPick.findMany({
        where: { seasonId: season.id },
        select: { participantId: true, matchupId: true, teamId: true },
      }),
    ]);
    const byPerson = new Map<string, Map<string, string>>();
    for (const p of picks) {
      let m = byPerson.get(p.participantId);
      if (!m) byPerson.set(p.participantId, (m = new Map()));
      m.set(p.matchupId, p.teamId);
    }
    const replay = buildReplay(
      games.map((g) => ({
        id: g.id,
        name: g.name ?? `${g.awayTeam.name} vs ${g.homeTeam.name}`,
        startDate: g.startDate,
        homeTeamId: g.homeTeamId,
        awayTeamId: g.awayTeamId,
        homeTeamName: g.homeTeam.name,
        awayTeamName: g.awayTeam.name,
        homeScore: g.homeScore ?? 0,
        awayScore: g.awayScore ?? 0,
        homePointValue: g.homePointValue,
        awayPointValue: g.awayPointValue,
      })),
      people,
      byPerson
    );
    return { ...replay, meId: meFrom(input?.token) };
  }),
});
