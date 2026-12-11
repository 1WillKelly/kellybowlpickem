import { type Season } from "@prisma/client";
import { DEFAULT_PLAYOFF_SEEDS } from "server/constants/season-config";
import { prisma } from "server/db/client";

/**
 * Fills in the season's default playoff seeds (season-config) if no seeds
 * have been entered yet. Never touches seeds an admin has saved.
 */
export const applyDefaultSeeds = async (
  season: Pick<Season, "id" | "year">
): Promise<{ applied: number; reason?: string }> => {
  const defaults = DEFAULT_PLAYOFF_SEEDS[season.year];
  if (!defaults?.length) {
    return { applied: 0, reason: "no defaults for this season" };
  }
  if (await prisma.playoffSeed.count({ where: { seasonId: season.id } })) {
    return { applied: 0, reason: "seeds already set" };
  }

  const data = [];
  for (const d of defaults) {
    // Teams are shared across seasons; create any that haven't been synced.
    const team =
      (await prisma.footballTeam.findFirst({ where: { apiId: d.apiId } })) ??
      (await prisma.footballTeam.create({
        // No logo needed: TeamLogo falls back to ESPN's CDN by apiId.
        data: { apiId: d.apiId, name: d.name },
      }));
    data.push({ seasonId: season.id, seed: d.seed, teamId: team.id });
  }
  await prisma.playoffSeed.createMany({ data });
  return { applied: data.length };
};
