import { resolvePicksDeadline, isGameLocked } from "../picks-deadline";

const at = (iso: string) => new Date(iso);
const games = [
  { startDate: at("2026-12-20T00:00:00Z") },
  { startDate: at("2026-12-16T00:00:00Z") },
];

describe("picks deadline", () => {
  test("admin override wins", () => {
    const d = resolvePicksDeadline(
      { id: "s", year: 2026, bracketLocksAt: at("2026-12-14T00:00:00Z") },
      games,
      at("2026-12-13T00:00:00Z")
    );
    expect(d.source).toBe("admin");
    expect(d.deadline).toEqual(at("2026-12-14T00:00:00Z"));
    expect(d.locked).toBe(false);
  });

  test("2026 uses the pinned first kickoff, Dec 15 2:30 PM PT", () => {
    const d = resolvePicksDeadline(
      { id: "s", year: 2026, bracketLocksAt: null },
      games
    );
    expect(d.source).toBe("season-config");
    expect(d.deadline?.toISOString()).toBe("2026-12-15T22:30:00.000Z");
  });

  test("locks exactly at the deadline", () => {
    const season = { id: "s", year: 2026, bracketLocksAt: null };
    expect(
      resolvePicksDeadline(season, games, at("2026-12-15T22:29:59Z")).locked
    ).toBe(false);
    expect(
      resolvePicksDeadline(season, games, at("2026-12-15T22:30:00Z")).locked
    ).toBe(true);
  });

  test("other years fall back to the earliest game", () => {
    const d = resolvePicksDeadline(
      { id: "s", year: 1999, bracketLocksAt: null },
      games
    );
    expect(d.source).toBe("first-kickoff");
    expect(d.deadline).toEqual(at("2026-12-16T00:00:00Z"));
  });

  test("a game that already kicked off is locked even before the deadline", () => {
    const deadline = resolvePicksDeadline(
      { id: "s", year: 2026, bracketLocksAt: null },
      games,
      at("2026-12-10T00:00:00Z")
    );
    const now = at("2026-12-10T00:00:00Z");
    expect(
      isGameLocked({ startDate: at("2026-12-09T00:00:00Z") }, deadline, now)
    ).toBe(true);
    expect(
      isGameLocked({ startDate: at("2026-12-20T00:00:00Z") }, deadline, now)
    ).toBe(false);
  });

  test("an extended deadline keeps picks public once games have kicked off", () => {
    const season = {
      id: "s",
      year: 2026,
      bracketLocksAt: at("2026-12-16T03:00:00Z"),
    };
    const kickoff = [{ startDate: at("2026-12-15T22:30:00Z") }, ...games];
    const before = resolvePicksDeadline(
      season,
      kickoff,
      at("2026-12-15T20:00:00Z")
    );
    expect(before.public).toBe(false);
    const now = at("2026-12-15T23:00:00Z");
    const during = resolvePicksDeadline(season, kickoff, now);
    expect(during.public).toBe(true);
    expect(during.locked).toBe(false);
    expect(
      isGameLocked({ startDate: at("2026-12-15T22:30:00Z") }, during, now)
    ).toBe(true);
    expect(
      isGameLocked({ startDate: at("2026-12-16T00:00:00Z") }, during, now)
    ).toBe(false);
  });

  test("a late entry window keeps picks open past the deadline", () => {
    const season = {
      id: "s",
      year: 1999,
      bracketLocksAt: null,
      lateEntryHours: 5,
    };
    const kickoff = at("2026-12-15T22:30:00Z");
    const list = [{ startDate: kickoff }];
    const during = resolvePicksDeadline(
      season,
      list,
      at("2026-12-16T02:00:00Z")
    );
    expect(during.baseDeadline).toEqual(kickoff);
    expect(during.deadline).toEqual(at("2026-12-16T03:30:00Z"));
    expect(during.locked).toBe(false);
    expect(during.public).toBe(true);
    expect(
      isGameLocked({ startDate: kickoff }, during, at("2026-12-16T02:00:00Z"))
    ).toBe(true);
    expect(
      resolvePicksDeadline(season, list, at("2026-12-16T03:30:00Z")).locked
    ).toBe(true);
  });
});

describe("late entry default", () => {
  test("new seasons get a 24-hour late entry window", async () => {
    const { prisma } = await import("server/db/client");
    const season = await prisma.season.create({
      data: { year: 2099, displayName: "Test 2099" },
    });
    try {
      expect(season.lateEntryHours).toBe(24);
    } finally {
      await prisma.season.delete({ where: { id: season.id } });
    }
  });
});
