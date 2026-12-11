import { type NextApiRequest, type NextApiResponse } from "next";
import { prisma } from "server/db/client";
import { getSeason, syncBowlGames } from "server/sync/season";
import { syncPlayoffPicks } from "server/sync/bracket";
import { applyDefaultSeeds } from "server/sync/default-seeds";
import { playoffRound } from "utils/playoff";
import { webhookAuth } from "./auth";

const syncBowlGamesEndpoint = async (
  _req: NextApiRequest,
  res: NextApiResponse
) => {
  await syncBowlGames();
  const season = await getSeason();
  const seeds = await applyDefaultSeeds(season);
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
    defaultSeeds: seeds,
    playoff,
  });
};

export default webhookAuth(syncBowlGamesEndpoint);
