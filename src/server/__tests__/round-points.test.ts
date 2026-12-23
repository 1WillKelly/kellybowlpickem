import { Prisma } from "@prisma/client";
import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { createMatchup } from "test/test-helpers";
import {
  applyRoundPoints,
  getRoundPoints,
  quarterfinalSideJson,
  roundPointsFor,
} from "server/round-points";

describe("points for later playoff rounds", () => {
  afterAll(async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
    await prisma.season.update({
      where: { id: season.id },
      data: { quarterfinalSidePoints: Prisma.DbNull, semifinalPoints: null },
    });
  });

  test("defaults: the bye team gets 28.5 + seed, the other side 38.5 - seed", () => {
    const points = getRoundPoints({
      semifinalPoints: null,
      quarterfinalSidePoints: null,
    });
    expect(points.semifinal).toBe(33.5);
    expect(
      points.quarterfinals
        .map((q) => [q.byeSeed, q.bye, q.challenger])
        .sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0))
    ).toEqual([
      [1, 29.5, 37.5],
      [2, 30.5, 36.5],
      [3, 31.5, 35.5],
      [4, 32.5, 34.5],
    ]);
  });

  test("saved values win, per side", () => {
    const points = getRoundPoints({
      semifinalPoints: 40,
      quarterfinalSidePoints: quarterfinalSideJson([
        { byeSeed: 1, bye: 10, challenger: 50 },
      ]) as never,
    });
    const seeds = { 1: "georgia" };
    expect(roundPointsFor(points, "QF1", "georgia", seeds)).toBe(10);
    expect(roundPointsFor(points, "QF1", "indiana", seeds)).toBe(50);
    expect(roundPointsFor(points, "SF2", "anyone", seeds)).toBe(40);
    expect(roundPointsFor(points, "FR1", "anyone", seeds)).toBeNull();
    // Unsaved quarterfinals keep their defaults
    expect(points.quarterfinals.find((q) => q.byeSeed === 2)?.bye).toBe(30.5);
  });

  test("stamps quarterfinal sides and semifinals onto the real games", async () => {
    const season = await getSeason();
    await prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } });
    const stamp = Date.now();
    const qf = await createMatchup(season, `qf-${stamp}`);
    const sf = await createMatchup(season, `sf-${stamp}`);
    const bowl = await createMatchup(season, `bowl-${stamp}`);
    await prisma.footballMatchup.update({
      where: { id: qf.id },
      data: {
        name: "College Football Playoff Quarterfinal at the Rose Bowl",
        homePointValue: 20,
        awayPointValue: 20,
      },
    });
    await prisma.footballMatchup.update({
      where: { id: sf.id },
      data: { name: "College Football Playoff Semifinal at the Orange Bowl" },
    });
    // The away team is the 1 seed (the bye), the home team came from 8/9.
    await prisma.playoffSeed.create({
      data: { seasonId: season.id, seed: 1, teamId: qf.awayTeamId },
    });
    await prisma.playoffSeed.create({
      data: { seasonId: season.id, seed: 8, teamId: qf.homeTeamId },
    });

    const points = async (id: string) =>
      prisma.footballMatchup.findUniqueOrThrow({
        where: { id },
        select: { homePointValue: true, awayPointValue: true },
      });

    expect(await applyRoundPoints(season)).toBe(2);
    expect(await points(qf.id)).toEqual({
      homePointValue: 37.5,
      awayPointValue: 29.5,
    });
    expect(await points(sf.id)).toEqual({
      homePointValue: 33.5,
      awayPointValue: 33.5,
    });
    // Nothing changed: nothing to do
    expect(await applyRoundPoints(season)).toBe(0);

    // An admin's values reset the games, never bowls
    const updated = await prisma.season.update({
      where: { id: season.id },
      data: {
        semifinalPoints: 35,
        quarterfinalSidePoints: quarterfinalSideJson([
          { byeSeed: 1, bye: 25, challenger: 42 },
        ]),
      },
    });
    expect(await applyRoundPoints(updated)).toBe(2);
    expect(await points(qf.id)).toEqual({
      homePointValue: 42,
      awayPointValue: 25,
    });
    expect(await points(sf.id)).toEqual({
      homePointValue: 35,
      awayPointValue: 35,
    });
    expect(await points(bowl.id)).toEqual({
      homePointValue: 32,
      awayPointValue: 34.5,
    });

    await prisma.footballMatchup.deleteMany({
      where: { id: { in: [qf.id, sf.id, bowl.id] } },
    });
  });
});
