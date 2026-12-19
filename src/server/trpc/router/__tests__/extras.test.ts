import { prisma } from "server/db/client";
import { getSeason } from "server/sync/season";
import { appRouter } from "../_app";

const DAY = 24 * 60 * 60 * 1000;
const caller = appRouter.createCaller({ session: null, prisma });

const setDeadline = async (deadline: Date | null, lateEntryHours = 0) => {
  const season = await getSeason();
  await prisma.season.update({
    where: { id: season.id },
    data: { bracketLocksAt: deadline, lateEntryHours },
  });
};

afterAll(async () => {
  await setDeadline(null, 24);
});

describe("extras", () => {
  test("are open to everyone once picks are public", async () => {
    await setDeadline(new Date(Date.now() - 1000));
    const odds = await caller.extras.odds();
    expect(Array.isArray(odds.participants)).toBe(true);
    const replay = await caller.extras.replay();
    expect(Array.isArray(replay.people)).toBe(true);
  });

  test("stay hidden from non-admins before the first kickoff", async () => {
    const season = await getSeason();
    const started = await prisma.footballMatchup.findMany({
      where: { seasonId: season.id, startDate: { lte: new Date() } },
      select: { id: true, startDate: true },
    });
    await prisma.footballMatchup.updateMany({
      where: { id: { in: started.map((g) => g.id) } },
      data: { startDate: new Date(Date.now() + DAY) },
    });
    try {
      await setDeadline(new Date(Date.now() + 7 * DAY));
      await expect(caller.extras.odds()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      await expect(caller.extras.replay()).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
    } finally {
      for (const g of started) {
        await prisma.footballMatchup.update({
          where: { id: g.id },
          data: { startDate: g.startDate },
        });
      }
    }
  });
});
