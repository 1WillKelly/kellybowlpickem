import { type NextApiRequest, type NextApiResponse } from "next";
import { settlePicks } from "server/sync/settle-picks";
import { syncPlayoffPicks } from "server/sync/bracket";
import { webhookAuth } from "./auth";

const settlePicksEndpoint = async (
  _req: NextApiRequest,
  res: NextApiResponse
) => {
  // Make sure locked bracket picks exist on playoff games before scoring.
  const playoff = await syncPlayoffPicks();
  const result = await settlePicks();
  res.status(200).json({
    ok: true,
    playoff,
    result,
  });
};

export default webhookAuth(settlePicksEndpoint);
