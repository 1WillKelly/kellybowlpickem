import { type NextApiRequest, type NextApiResponse } from "next";
import { prisma } from "server/db/client";
import { getSeason, syncBowlGames } from "server/sync/season";
import { syncPlayoffPicks } from "server/sync/bracket";
import { applyDefaultSeeds } from "server/sync/default-seeds";
import { playoffRound } from "utils/playoff";
import { syncLiveScores } from "server/sync/live-scores";
import { applyRoundPoints } from "server/round-points";
import { webhookAuth } from "./auth";

// Two outside APIs (CFBD and ESPN) plus ~40 game updates: Vercel's default
// limit (about 15s) is too short and the sync timed out.
export const maxDuration = 60;

const syncBowlGamesEndpoint = async (
  _req: NextApiRequest,
  res: NextApiResponse
) => {
  await syncBowlGames();
  const season = await getSeason();
  // ESPN carries DraftKings spreads (and any scores) too.
  const live = await syncLiveScores(season).catch((e: unknown) => ({
    error: e instanceof Error ? e.message : String(e),
  }));
  const seeds = await applyDefaultSeeds(season);
  // Later playoff games appear once their teams are known: give them their
  // round's flat points before anything is scored.
  const roundPointsApplied = await applyRoundPoints(season);
  const playoff = await syncPlayoffPicks();

  // A short report (shows up in the GitHub Actions log) so the state of the
  // live site can be checked without logging in. No participant data.
  const games = await prisma.footballMatchup.findMany({
    where: { seasonId: season.id },
    orderBy: { startDate: "asc" },
    select: {
      name: true,
      startDate: true,
      homePointValue: true,
      awayPointValue: true,
      isChampionship: true,
      homeSpread: true,
    },
  });
  const bowls = games.filter((g) => playoffRound(g) === null);
  res.status(200).json({
    ok: true,
    season: season.displayName,
    games: games.length,
    bowls: bowls.length,
    playoffGames: games.length - bowls.length,
    firstKickoff: games[0]?.startDate ?? null,
    missingPoints: games
      .filter((g) => !g.homePointValue || !g.awayPointValue)
      .map((g) => g.name),
    seedsSet: await prisma.playoffSeed.count({
      where: { seasonId: season.id },
    }),
    spreads: games.filter((g) => g.homeSpread !== null).length,
    live,
    defaultSeeds: seeds,
    roundPointsApplied,
    playoff,
  });
};

export default webhookAuth(syncBowlGamesEndpoint);
