import { kickoffPT, pickUpNext, upNextMood } from "../up-next";

// 2026-12-23 10:00 AM PT
const now = new Date("2026-12-23T18:00:00Z");
const at = (iso: string) => ({ startDate: new Date(iso) });

describe("up next", () => {
  test("rest of today when games are left today", () => {
    const games = [
      at("2026-12-23T22:00:00Z"),
      at("2026-12-24T01:30:00Z"),
      at("2026-12-26T18:00:00Z"),
    ];
    expect(pickUpNext(games, false, now)).toEqual({
      games: games.slice(0, 2),
      dayLabel: null,
    });
  });

  test("the next day with games, labeled", () => {
    const tomorrow = [at("2026-12-24T17:00:00Z"), at("2026-12-24T20:00:00Z")];
    expect(
      pickUpNext([...tomorrow, at("2026-12-27T17:00:00Z")], false, now)
    ).toEqual({
      games: tomorrow,
      dayLabel: "Tomorrow",
    });
    expect(pickUpNext([at("2026-12-26T18:00:00Z")], false, now).dayLabel).toBe(
      "Sat, Dec 26"
    );
  });

  test("while games are live, only what's left today", () => {
    expect(pickUpNext([at("2026-12-24T17:00:00Z")], true, now).games).toEqual(
      []
    );
  });

  test("times are Pacific", () => {
    expect(kickoffPT(new Date("2026-12-24T01:30:00Z"))).toBe("5:30 PM");
    expect(kickoffPT(new Date("2026-12-24T17:00:00Z"))).toBe("9 AM");
  });

  test("an emoji for the occasion", () => {
    const day = (iso: string, n = 1, round: string | null = null) =>
      Array.from({ length: n }, () => ({ startDate: new Date(iso), round }));
    expect(
      upNextMood([...day("2027-01-19T00:30:00Z", 1, "championship")]).emoji
    ).toBe("🏆");
    expect(upNextMood(day("2027-01-01T20:00:00Z", 2, "quarterfinal")).tag).toBe(
      "Playoffs"
    );
    expect(upNextMood(day("2027-01-01T20:00:00Z", 3)).emoji).toBe("🎆");
    expect(upNextMood(day("2026-12-24T20:00:00Z", 1)).emoji).toBe("🎄");
    expect(upNextMood(day("2026-12-27T20:00:00Z", 6))).toMatchObject({
      emoji: "📺",
      tag: "Big slate · 6 games",
    });
    expect(upNextMood(day("2026-12-27T20:00:00Z", 1))).toMatchObject({
      emoji: "🏈",
      tag: "1 game",
    });
  });
});
