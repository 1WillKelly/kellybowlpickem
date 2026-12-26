import {
  buildSchedule,
  daySummary,
  gameStatus,
  kickoffPT,
  type ScheduleGame,
  upNextMood,
} from "../schedule";

// 2026-12-23 10:00 AM PT
const now = new Date("2026-12-23T18:00:00Z");
const game = (iso: string, over: Partial<ScheduleGame> = {}): ScheduleGame => ({
  startDate: new Date(iso),
  completed: false,
  liveState: null,
  homeScore: null,
  awayScore: null,
  ...over,
});
const final = {
  completed: true,
  liveState: "post",
  homeScore: 7,
  awayScore: 3,
};
const live = { liveState: "in", homeScore: 0, awayScore: 0 };

describe("the day's schedule", () => {
  test("today keeps finished, live and upcoming games, in order", () => {
    const late = game("2026-12-24T01:30:00Z");
    const on = game("2026-12-23T17:00:00Z", live);
    const done = game("2026-12-23T16:00:00Z", final);
    const tomorrow = game("2026-12-24T17:00:00Z");
    const s = buildSchedule([late, tomorrow, on, done], now);
    expect(s.today).toEqual([done, on, late]);
    expect(s.next).toEqual({ label: "Tomorrow", games: [tomorrow] });
  });

  test("skips empty days and labels the next one by date", () => {
    const sat = [game("2026-12-26T18:00:00Z"), game("2026-12-26T21:00:00Z")];
    expect(buildSchedule([...sat, game("2026-12-28T18:00:00Z")], now)).toEqual({
      today: [],
      next: { label: "Sat, Dec 26", games: sat },
    });
    expect(buildSchedule([], now)).toEqual({ today: [], next: null });
  });

  test("a game still going after midnight keeps its day", () => {
    const hawaii = game("2026-12-24T05:00:00Z", live); // 9 PM PT Dec 23
    const earlier = game("2026-12-23T20:00:00Z", final);
    const next = game("2026-12-24T20:00:00Z");
    const s = buildSchedule(
      [earlier, hawaii, next],
      new Date("2026-12-24T08:30:00Z") // 12:30 AM PT Dec 24
    );
    expect(s.today).toEqual([earlier, hawaii]);
    expect(s.next).toEqual({ label: "Today", games: [next] });
  });

  test("status", () => {
    const at = "2026-12-23T20:00:00Z";
    expect(gameStatus(game(at))).toBe("upcoming");
    expect(gameStatus(game(at, live))).toBe("live");
    expect(gameStatus(game(at, final))).toBe("final");
    // ESPN closed it without a result: canceled or postponed
    expect(gameStatus(game(at, { liveState: "post" }))).toBe("off");
  });

  test("the day in one line", () => {
    const at = "2026-12-23T20:00:00Z";
    const many = (n: number, over: Partial<ScheduleGame> = {}) =>
      Array.from({ length: n }, () => game(at, over));
    const line = (
      today: ScheduleGame[],
      next: { label: string; games: ScheduleGame[] } | null = null
    ) => daySummary({ today, next });
    // Live games are their own count, never part of what's upcoming
    expect(line([...many(1, live), ...many(4)])).toBe(
      "5 games today · 1 live · 4 upcoming"
    );
    expect(line([...many(2, final), ...many(1, live), ...many(5)])).toBe(
      "8 games today · 2 final · 1 live · 5 upcoming"
    );
    expect(line([...many(2, final), ...many(1)])).toBe(
      "3 games today · 2 final · 1 upcoming"
    );
    expect(line(many(3))).toBe("3 games today");
    expect(line(many(1, live))).toBe("1 game today");
    const tomorrow = { label: "Tomorrow", games: many(3) };
    expect(line(many(2, final), tomorrow)).toBe(
      "All 2 games final today · Tomorrow: 3 games"
    );
    expect(line(many(1, final))).toBe("Today's game is final");
    expect(line([], tomorrow)).toBe("See all 3 games");
  });

  test("times are Pacific", () => {
    expect(kickoffPT(new Date("2026-12-24T01:30:00Z"))).toBe("5:30 PM");
    expect(kickoffPT(new Date("2026-12-24T17:00:00Z"))).toBe("9 AM");
  });

  test("an emoji for the occasion", () => {
    const day = (iso: string, n = 1, round: string | null = null) =>
      Array.from({ length: n }, () => ({ startDate: new Date(iso), round }));
    expect(
      upNextMood(day("2027-01-19T00:30:00Z", 1, "championship")).emoji
    ).toBe("🏆");
    expect(upNextMood(day("2027-01-01T20:00:00Z", 2, "quarterfinal")).tag).toBe(
      "Playoffs"
    );
    expect(upNextMood(day("2027-01-01T20:00:00Z", 3)).emoji).toBe("🎆");
    expect(upNextMood(day("2026-12-24T20:00:00Z", 1)).emoji).toBe("🎄");
    expect(upNextMood(day("2026-12-27T20:00:00Z", 6))).toEqual({
      emoji: "📺",
      tag: null,
    });
    expect(upNextMood(day("2026-12-27T20:00:00Z", 1))).toEqual({
      emoji: "🏈",
      tag: null,
    });
  });
});
