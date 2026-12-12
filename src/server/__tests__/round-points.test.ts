import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { createMatchup } from "test/test-helpers";
import { applyRoundPoints, getRoundPoints } from "server/round-points";

describe("flat points for later playoff rounds", () => {
  afterAll(async () => {
    const season = await getSeason();
    await prisma.season.update({
      where: { id: season.id },
      data: { quarterfinalPoints: null, semifinalPoints: null },
    });
  });

  test("defaults, then fills and resets quarterfinal and semifinal games", async () => {
    const season = await getSeason();
    expect(getRoundPoints(season)).toEqual({ quarterfinal: 20, semifinal: 30 });

    const stamp = Date.now();
    const qf = await createMatchup(season, `qf-${stamp}`);
    const sf = await createMatchup(season, `sf-${stamp}`);
    const bowl = await createMatchup(season, `bowl-${stamp}`);
    await prisma.footballMatchup.update({
      where: { id: qf.id },
      data: {
        name: "College Football Playoff Quarterfinal at the Rose Bowl",
        homePointValue: null,
        awayPointValue: null,
      },
    });
    await prisma.footballMatchup.update({
      where: { id: sf.id },
      data: {
        name: "College Football Playoff Semifinal at the Orange Bowl",
        homePointValue: 5,
        awayPointValue: 5,
      },
    });

    // Only games without points are filled
    expect(await applyRoundPoints(season)).toBe(1);
    const points = async (id: string) =>
      prisma.footballMatchup.findUniqueOrThrow({
        where: { id },
        select: { homePointValue: true, awayPointValue: true },
      });
    expect(await points(qf.id)).toEqual({
      homePointValue: 20,
      awayPointValue: 20,
    });
    expect(await points(sf.id)).toEqual({
      homePointValue: 5,
      awayPointValue: 5,
    });

    // An admin's new values reset every later-round game, never bowls
    const updated = await prisma.season.update({
      where: { id: season.id },
      data: { quarterfinalPoints: 25, semifinalPoints: 35 },
    });
    expect(await applyRoundPoints(updated, { overwrite: true })).toBe(2);
    expect(await points(qf.id)).toEqual({
      homePointValue: 25,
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
