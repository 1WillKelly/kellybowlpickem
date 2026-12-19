import { z } from "zod";
import { verifyEntryToken } from "server/entry-token";
import { loadSimInput, seasonParticipants } from "server/odds/load";
import { simulate } from "server/odds/simulate";
import { buildReplay } from "server/replay";
import { getSeason } from "server/sync/season";
import { refreshLiveScoresIfStale } from "server/sync/live-scores";
import { TRPCError } from "@trpc/server";
import { type PrismaClient } from "@prisma/client";
import { type Session } from "next-auth";
import { adminSourceForEmail } from "server/admin/access";
import { getPicksDeadline } from "server/picks-deadline";
import { router, publicProcedure } from "../trpc";

/**
 * Fun extras: win odds and the standings replay, open to everyone. Both
 * reveal everyone's picks, so until picks go public (first kickoff) only
 * admins can see them.
 */
const input = z.object({ token: z.string().optional() }).optional();

const meFrom = (token?: string) => (token ? verifyEntryToken(token) : null);

const requirePicksPublic = async (
  season: Awaited<ReturnType<typeof getSeason>>,
  ctx: { session: Session | null; prisma: PrismaClient }
) => {
  const deadline = await getPicksDeadline(season);
  if (deadline.public) return;
  const email = ctx.session?.user?.email;
  if (email && (await adminSourceForEmail(ctx.prisma, email))) return;
  throw new TRPCError({
    code: "FORBIDDEN",
    message: "Extras open once the first game kicks off.",
  });
};

// The odds take a moment to simulate: share one run per minute.
const ODDS_TTL_MS = 60 * 1000;
let oddsCache: {
  at: number;
  seasonId: string;
  result: ReturnType<typeof simulate>;
} | null = null;

export const extrasRouter = router({
  odds: publicProcedure.input(input).query(async ({ ctx, input }) => {
    const season = await getSeason();
    await requirePicksPublic(season, ctx);
    await refreshLiveScoresIfStale(season);
    const now = Date.now();
    if (
      !oddsCache ||
      oddsCache.seasonId !== season.id ||
      now - oddsCache.at > ODDS_TTL_MS
    ) {
      const sim = await loadSimInput(season);
      oddsCache = {
        at: now,
        seasonId: season.id,
        result: simulate(sim, { simulations: 10000 }),
      };
    }
    return { ...oddsCache.result, meId: meFrom(input?.token) };
  }),

  replay: publicProcedure.input(input).query(async ({ ctx, input }) => {
    const season = await getSeason();
    await requirePicksPublic(season, ctx);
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
