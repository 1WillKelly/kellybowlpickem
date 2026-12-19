import { cachedOdds, clearOddsCache, fingerprint } from "../cache";
import { type SimInput } from "../simulate";

const game = (over: Partial<SimInput["games"][number]> = {}) => ({
  id: "g1",
  name: "Bowl",
  homeTeamId: "h",
  awayTeamId: "a",
  homeTeamName: "Home",
  awayTeamName: "Away",
  completed: false,
  homeScore: null,
  awayScore: null,
  homeSpread: -3,
  liveState: null,
  liveDetail: null,
  homePointValue: 1,
  awayPointValue: 1,
  startDate: new Date("2026-12-20T00:00:00Z"),
  ...over,
});

const input = (over: Partial<SimInput["games"][number]> = {}): SimInput => ({
  games: [game(over)],
  playoffGames: [],
  seeds: {},
  teamNames: {},
  slotFallbackPoints: { quarterfinal: 2, semifinal: 3, final: 45 },
  participants: [
    { id: "p1", name: "One", picks: { g1: "h" }, bracket: {} },
    { id: "p2", name: "Two", picks: { g1: "a" }, bracket: {} },
  ],
});

beforeEach(clearOddsCache);

describe("odds cache", () => {
  test("fingerprint ignores key order", () => {
    const a = input();
    const b = { ...input(), participants: [...a.participants] };
    b.participants[0] = {
      bracket: {},
      picks: { g1: "h" },
      name: "One",
      id: "p1",
    };
    expect(fingerprint(a)).toBe(fingerprint(b));
  });

  test("reuses a result until the inputs change", () => {
    const first = cachedOdds(input(), 500);
    expect(cachedOdds(input(), 500)).toBe(first);
    expect(first.live).toBe(false);

    const scored = cachedOdds(
      input({
        liveState: "in",
        homeScore: 7,
        awayScore: 0,
        liveDetail: "Q1 5:00",
      }),
      500
    );
    expect(scored).not.toBe(first);
    expect(scored.live).toBe(true);
    // Going back to an earlier state is still a hit.
    expect(cachedOdds(input(), 500)).toBe(first);
  });
});
