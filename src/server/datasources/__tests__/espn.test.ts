import { formatLiveDetail, parseScoreboard } from "../espn";
import fixture from "../../sync/__tests__/fixtures/espn-scoreboard.json";

describe("ESPN scoreboard", () => {
  test("reads a scheduled game and its DraftKings spread (real snapshot)", () => {
    const [game, title] = parseScoreboard(fixture);
    expect(game).toMatchObject({
      id: "401874403",
      state: "pre",
      completed: false,
      homeTeamApiId: "202",
      awayTeamApiId: "338",
      // Not started: ESPN's "0" scores are not real scores
      homeScore: null,
      awayScore: null,
      homeSpread: -7,
      overUnder: 51.5,
      homeRecord: "7-5",
      awayRecord: "6-6",
      homeAbbr: "TLSA",
      awayAbbr: null,
    });
    expect(game?.startDate?.toISOString()).toBe("2026-12-15T22:30:00.000Z");
    // TBD teams have negative ids
    expect(title).toMatchObject({ homeTeamApiId: null, awayTeamApiId: null });
  });

  test("reads live and final games", () => {
    const status = (state: string, extra: object = {}) => ({
      type: { state, completed: state === "post", shortDetail: "x" },
      ...extra,
    });
    const event = (s: object) => ({
      id: 1,
      date: "2026-12-19T17:00Z",
      competitions: [
        {
          status: s,
          competitors: [
            { homeAway: "home", team: { id: "2633" }, score: "21" },
            { homeAway: "away", team: { id: "2294" }, score: "14" },
          ],
        },
      ],
    });
    const [live] = parseScoreboard({
      events: [event(status("in", { period: 3, displayClock: "7:42" }))],
    });
    expect(live).toMatchObject({
      state: "in",
      completed: false,
      homeScore: 21,
      awayScore: 14,
      detail: "Q3 7:42",
      homeSpread: null,
    });
    const [final] = parseScoreboard({ events: [event(status("post"))] });
    expect(final).toMatchObject({ state: "post", completed: true });
    expect(parseScoreboard({ nonsense: true })).toEqual([]);
    expect(parseScoreboard(null)).toEqual([]);
  });

  test("formats the game clock", () => {
    const f = (period: number, shortDetail = "") =>
      formatLiveDetail({
        type: { state: "in", shortDetail },
        period,
        displayClock: "2:00",
      });
    expect(f(1)).toBe("Q1 2:00");
    expect(f(2, "Halftime")).toBe("Halftime");
    expect(f(5)).toBe("OT");
    expect(f(6)).toBe("OT2");
    expect(
      formatLiveDetail({ type: { state: "post", shortDetail: "Final" } })
    ).toBe("Final");
  });
});
