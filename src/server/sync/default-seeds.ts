import { type Season } from "@prisma/client";
import {
  DEFAULT_PLAYOFF_SEEDS,
  PLACEHOLDER_PLAYOFF_SEEDS,
} from "server/constants/season-config";
import { prisma } from "server/db/client";
import { getPicksDeadline } from "server/picks-deadline";

/**
 * Fills in the season's playoff seeds (season-config) if none have been
 * entered yet, or if the season still has the stand-in seeds (last season's
 * bracket). Never touches seeds an admin has changed, and nothing after the
 * picks deadline.
 *
 * Replacing stand-in seeds clears every bracket and champion pick for the
 * season: they were made against the wrong field.
 */
export const applyDefaultSeeds = async (
  season: Pick<Season, "id" | "year"> & Partial<Pick<Season, "bracketLocksAt">>
): Promise<{ applied: number; clearedPicks?: number; reason?: string }> => {
  const defaults = DEFAULT_PLAYOFF_SEEDS[season.year];
  if (!defaults?.length) {
    return { applied: 0, reason: "no defaults for this season" };
  }

  const existing = await prisma.playoffSeed.findMany({
    where: { seasonId: season.id },
    include: { team: { select: { apiId: true } } },
  });
  const signature = (seeds: { seed: number; apiId: string }[]) =>
    [...seeds]
      .sort((a, b) => a.seed - b.seed)
      .map((s) => `${s.seed}:${s.apiId}`)
      .join(",");
  const existingSignature = signature(
    existing.map((s) => ({ seed: s.seed, apiId: s.team.apiId }))
  );
  const placeholder = PLACEHOLDER_PLAYOFF_SEEDS[season.year];
  const onPlaceholder =
    !!placeholder?.length && existingSignature === signature(placeholder);

  if (existing.length && !onPlaceholder) {
    return { applied: 0, reason: "seeds already set" };
  }
  if (
    onPlaceholder &&
    (
      await getPicksDeadline({
        ...season,
        bracketLocksAt: season.bracketLocksAt ?? null,
      })
    ).locked
  ) {
    return { applied: 0, reason: "picks are locked" };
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

  const [bracket, champions] = await prisma.$transaction([
    prisma.participantBracketPick.deleteMany({
      where: { seasonId: season.id },
    }),
    prisma.participantChampionshipPick.deleteMany({
      where: { seasonId: season.id },
    }),
    prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } }),
    prisma.playoffSeed.createMany({ data }),
  ]);
  return {
    applied: data.length,
    clearedPicks: bracket.count + champions.count,
  };
};
