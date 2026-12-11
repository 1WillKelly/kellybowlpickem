import { type NextApiRequest, type NextApiResponse } from "next";
import { syncScores } from "server/sync/scores";
import { getSeason } from "server/sync/season";
import { syncLiveScores } from "server/sync/live-scores";
import { prisma } from "server/db/client";
import { webhookAuth } from "./auth";

export const maxDuration = 30; // This function can run for a maximum of 5 seconds

const syncScoresEndpoint = async (
  _req: NextApiRequest,
  res: NextApiResponse
) => {
  const now = new Date();
  // December on January
  if (now.getMonth() !== 11 && now.getMonth() !== 0) {
    res.status(200).json({
      ok: true,
      message: "Skipped because out of bowl season",
    });
    return;
  }

  // ESPN first: it's live and free. CollegeFootballData is the fallback.
  const season = await getSeason();
  try {
    const live = await syncLiveScores(season);
    await prisma.season.update({
      where: { id: season.id },
      data: { scoresCheckedAt: new Date() },
    });
    res.status(200).json({ ok: true, source: "espn", ...live });
    return;
  } catch (e) {
    console.error("ESPN scores failed, falling back to CFBD", e);
  }
  const synced = await syncScores();
  res.status(200).json({
    ok: true,
    source: "cfbd",
    synced: synced.length,
  });
};

export default webhookAuth(syncScoresEndpoint);
