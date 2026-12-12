import { type Season } from "@prisma/client";
import {
  DEFAULT_QUARTERFINAL_POINTS,
  DEFAULT_SEMIFINAL_POINTS,
} from "server/constants/point-constants";
import { prisma } from "server/db/client";
import { playoffRound } from "utils/playoff";

export interface RoundPoints {
  quarterfinal: number;
  semifinal: number;
}

export const getRoundPoints = (
  season: Pick<Season, "quarterfinalPoints" | "semifinalPoints">
): RoundPoints => ({
  quarterfinal: season.quarterfinalPoints ?? DEFAULT_QUARTERFINAL_POINTS,
  semifinal: season.semifinalPoints ?? DEFAULT_SEMIFINAL_POINTS,
});

/**
 * Gives quarterfinal and semifinal games their round's flat points. Games
 * without points always get them; with `overwrite`, every one is reset (an
 * admin changed a round's value). Returns how many games changed.
 */
export const applyRoundPoints = async (
  season: Pick<Season, "id" | "quarterfinalPoints" | "semifinalPoints">,
  { overwrite = false } = {}
): Promise<number> => {
  const points = getRoundPoints(season);
  const games = await prisma.footballMatchup.findMany({
    where: { seasonId: season.id },
    select: {
      id: true,
      name: true,
      isChampionship: true,
      homePointValue: true,
      awayPointValue: true,
    },
  });
  const updates = [];
  for (const g of games) {
    const round = playoffRound(g);
    if (round !== "quarterfinal" && round !== "semifinal") continue;
    const value = points[round];
    const needsIt =
      g.homePointValue === null ||
      g.awayPointValue === null ||
      (overwrite && (g.homePointValue !== value || g.awayPointValue !== value));
    if (!needsIt) continue;
    updates.push(
      prisma.footballMatchup.update({
        where: { id: g.id },
        data: { homePointValue: value, awayPointValue: value },
      })
    );
  }
  if (updates.length) await prisma.$transaction(updates);
  return updates.length;
};
