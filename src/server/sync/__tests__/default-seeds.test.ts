import { prisma } from "server/db/client";
import {
  DEFAULT_PLAYOFF_SEEDS,
  PLACEHOLDER_PLAYOFF_SEEDS,
} from "server/constants/season-config";
import { applyDefaultSeeds } from "../default-seeds";
import { getSeason } from "../season";

// A fixed season year with defaults, so this doesn't depend on today's date
const year = 2026;

const seedNames = async (seasonId: string) =>
  (
    await prisma.playoffSeed.findMany({
      where: { seasonId },
      include: { team: true },
      orderBy: { seed: "asc" },
    })
  ).map((s) => s.team.name);

describe("default playoff seeds", () => {
  beforeEach(async () => {
    const season = await getSeason();
    await prisma.participantBracketPick.deleteMany({
      where: { seasonId: season.id },
    });
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
  });
  afterAll(async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
  });

  test("fills in this season's seeds once, and never overwrites", async () => {
    const season = await getSeason();
    const defaults = DEFAULT_PLAYOFF_SEEDS[year] ?? [];
    expect(defaults).toHaveLength(12);

    const first = await applyDefaultSeeds({ id: season.id, year });
    expect(first.applied).toBe(12);
    expect(await seedNames(season.id)).toEqual(defaults.map((d) => d.name));

    const second = await applyDefaultSeeds({ id: season.id, year });
    expect(second).toEqual({ applied: 0, reason: "seeds already set" });

    expect(
      await applyDefaultSeeds({ id: season.id, year: 1999 })
    ).toMatchObject({ applied: 0 });
  });

  test("replaces last season's stand-in seeds and clears bracket picks", async () => {
    const season = await getSeason();
    const placeholder = PLACEHOLDER_PLAYOFF_SEEDS[year] ?? [];
    for (const p of placeholder) {
      const team =
        (await prisma.footballTeam.findFirst({ where: { apiId: p.apiId } })) ??
        (await prisma.footballTeam.create({
          data: { apiId: p.apiId, name: p.name },
        }));
      await prisma.playoffSeed.create({
        data: { seasonId: season.id, seed: p.seed, teamId: team.id },
      });
    }
    const participant = await prisma.participant.create({
      data: { name: "Seed Tester", email: "seed-tester@example.com" },
    });
    const ohioState = await prisma.footballTeam.findFirstOrThrow({
      where: { apiId: "194" },
    });
    await prisma.participantBracketPick.create({
      data: {
        seasonId: season.id,
        participantId: participant.id,
        slot: "QF1",
        teamId: ohioState.id,
      },
    });

    // Still before the deadline, whatever today's date is.
    const result = await applyDefaultSeeds({
      id: season.id,
      year,
      bracketLocksAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    expect(result).toMatchObject({ applied: 12, clearedPicks: 1 });
    const names = await seedNames(season.id);
    expect(names[0]).toBe("Georgia");
    expect(names).not.toContain("Ohio State");
    expect(
      await prisma.participantBracketPick.count({
        where: { participantId: participant.id },
      })
    ).toBe(0);

    // An admin's own seeds are never replaced
    const georgia = await prisma.playoffSeed.findFirstOrThrow({
      where: { seasonId: season.id, seed: 1 },
    });
    await prisma.playoffSeed.update({
      where: { id: georgia.id },
      data: { teamId: ohioState.id },
    });
    expect(await applyDefaultSeeds({ id: season.id, year })).toMatchObject({
      applied: 0,
      reason: "seeds already set",
    });
    await prisma.participant.delete({ where: { id: participant.id } });
  });
});
