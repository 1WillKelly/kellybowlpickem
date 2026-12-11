import { type NextApiRequest, type NextApiResponse } from "next";
import { syncBowlGames } from "server/sync/season";
import { syncPlayoffPicks } from "server/sync/bracket";
import { webhookAuth } from "./auth";

const syncBowlGamesEndpoint = async (
  _req: NextApiRequest,
  res: NextApiResponse
) => {
  await syncBowlGames();
  const playoff = await syncPlayoffPicks();
  res.status(200).json({
    ok: true,
    playoff,
  });
};

export default webhookAuth(syncBowlGamesEndpoint);
