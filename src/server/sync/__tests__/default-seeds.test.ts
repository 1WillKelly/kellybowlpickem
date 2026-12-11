import { prisma } from "server/db/client";
import { DEFAULT_PLAYOFF_SEEDS } from "server/constants/season-config";
import { applyDefaultSeeds } from "../default-seeds";
import { getSeason } from "../season";

describe("default playoff seeds", () => {
  afterAll(async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
  });

  test("fills in last season's seeds once, and never overwrites", async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
    // A fake season year with defaults, so this doesn't depend on today's date
    const year = 2026;
    const defaults = DEFAULT_PLAYOFF_SEEDS[year] ?? [];
    expect(defaults).toHaveLength(12);

    const first = await applyDefaultSeeds({ id: season.id, year });
    expect(first.applied).toBe(12);
    const seeds = await prisma.playoffSeed.findMany({
      where: { seasonId: season.id },
      include: { team: true },
      orderBy: { seed: "asc" },
    });
    expect(seeds.map((s) => s.team.name)).toEqual(defaults.map((d) => d.name));
    expect(seeds[0]?.team.apiId).toBe("84");

    const second = await applyDefaultSeeds({ id: season.id, year });
    expect(second).toEqual({ applied: 0, reason: "seeds already set" });

    expect(
      await applyDefaultSeeds({ id: season.id, year: 1999 })
    ).toMatchObject({ applied: 0 });
  });
});
