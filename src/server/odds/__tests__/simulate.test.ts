import {
  fractionRemaining,
  MARGIN_SD,
  marginSd,
  homeWinChance,
  normalCdf,
  seedWinChance,
  simulate,
  type SimGame,
  type SimInput,
} from "../simulate";
import { buildReplay, rankScores } from "server/replay";

const game = (id: string, over: Partial<SimGame> = {}): SimGame => ({
  id,
  name: `${id} Bowl`,
  homeTeamId: `${id}-home`,
  awayTeamId: `${id}-away`,
  homeTeamName: `${id} Home`,
  awayTeamName: `${id} Away`,
  completed: false,
  homeScore: null,
  awayScore: null,
  homeSpread: null,
  liveState: null,
  liveDetail: null,
  homePointValue: 10,
  awayPointValue: 10,
  startDate: new Date("2026-12-20T00:00:00Z"),
  ...over,
});

const input = (over: Partial<SimInput>): SimInput => ({
  games: [],
  playoffGames: [],
  seeds: {},
  teamNames: {},
  slotFallbackPoints: { quarterfinal: 20, semifinal: 30, final: 45 },
  participants: [],
  ...over,
});

describe("win probability model", () => {
  test("normal CDF", () => {
    expect(normalCdf(0)).toBeCloseTo(0.5, 6);
    expect(normalCdf(1.96)).toBeCloseTo(0.975, 3);
  });

  test("a 7-point home favorite wins about two thirds of the time", () => {
    const p = homeWinChance(game("g", { homeSpread: -7 }));
    expect(p).toBeGreaterThan(0.64);
    expect(p).toBeLessThan(0.72);
    expect(homeWinChance(game("g"))).toBe(0.5);
  });

  test("the over/under scales how predictable a game is", () => {
    expect(marginSd(null)).toBe(MARGIN_SD);
    expect(marginSd(55)).toBeCloseTo(MARGIN_SD, 6);
    expect(marginSd(40)).toBeLessThan(MARGIN_SD);
    expect(marginSd(70)).toBeGreaterThan(MARGIN_SD);
    // Clamped: a silly line can't make odds extreme
    expect(marginSd(5)).toBe(marginSd(35));
    expect(marginSd(200)).toBe(marginSd(80));

    const low = homeWinChance(game("g", { homeSpread: -7, overUnder: 40 }));
    const high = homeWinChance(game("g", { homeSpread: -7, overUnder: 70 }));
    expect(low).toBeGreaterThan(high);
    expect(low).toBeGreaterThan(0.7);
    expect(high).toBeLessThan(0.67);
  });

  test("time left comes from ESPN's clock", () => {
    expect(fractionRemaining("Q3 7:42")).toBeCloseTo((15 + 7.7) / 60, 2);
    expect(fractionRemaining("Halftime")).toBe(0.5);
    expect(fractionRemaining("Q4 0:00")).toBe(0);
    expect(fractionRemaining(null)).toBeNull();
  });

  test("a big late lead is nearly a lock, even as the underdog", () => {
    const p = homeWinChance(
      game("g", {
        homeSpread: 10,
        liveState: "in",
        liveDetail: "Q4 2:00",
        homeScore: 31,
        awayScore: 10,
      })
    );
    expect(p).toBeGreaterThan(0.99);
  });

  test("better seeds are favored when there's no line", () => {
    expect(seedWinChance(1, 12)).toBeGreaterThan(0.75);
    expect(seedWinChance(8, 9)).toBeGreaterThan(0.5);
    expect(seedWinChance(8, 9)).toBeLessThan(0.6);
  });
});

describe("simulate", () => {
  test("a coin-flip game splits the odds; ties share first", () => {
    const g = game("a");
    const result = simulate(
      input({
        games: [g],
        participants: [
          { id: "p1", name: "One", picks: { a: g.homeTeamId }, bracket: {} },
          { id: "p2", name: "Two", picks: { a: g.awayTeamId }, bracket: {} },
          { id: "p3", name: "Three", picks: {}, bracket: {} },
        ],
      }),
      { simulations: 4000 }
    );
    const by = Object.fromEntries(result.participants.map((p) => [p.id, p]));
    expect(by.p1?.winChance).toBeCloseTo(0.5, 1);
    expect(by.p2?.winChance).toBeCloseTo(0.5, 1);
    expect(by.p3?.winChance).toBe(0);
    const total = result.participants.reduce((a, p) => a + p.winChance, 0);
    expect(total).toBeCloseTo(1, 6);
    // p1 should root for the home team
    expect(by.p1?.rootFor[0]).toMatchObject({ key: "a", teamId: g.homeTeamId });
    expect(by.p1?.rootFor[0]?.swing).toBeCloseTo(1, 1);
  });

  test("finished games count as points; out-of-reach players are eliminated", () => {
    const done = game("done", {
      completed: true,
      homeScore: 30,
      awayScore: 10,
      homePointValue: 50,
    });
    const open = game("open");
    const result = simulate(
      input({
        games: [done, open],
        participants: [
          {
            id: "lead",
            name: "Lead",
            picks: { done: done.homeTeamId },
            bracket: {},
          },
          {
            id: "chase",
            name: "Chase",
            picks: { done: done.awayTeamId, open: open.homeTeamId },
            bracket: {},
          },
        ],
      }),
      { simulations: 500 }
    );
    const lead = result.participants.find((p) => p.id === "lead");
    const chase = result.participants.find((p) => p.id === "chase");
    expect(lead).toMatchObject({ points: 50, winChance: 1 });
    expect(chase).toMatchObject({ points: 0, maxPoints: 10, eliminated: true });
    expect(result.remainingGames).toBe(1);
  });

  test("plays out the bracket from the seeds", () => {
    const seeds: Record<number, string> = {};
    for (let s = 1; s <= 12; s++) seeds[s] = `seed${s}`;
    const result = simulate(
      input({
        seeds,
        participants: [
          { id: "chalk", name: "Chalk", picks: {}, bracket: { F: "seed1" } },
          { id: "longshot", name: "Long", picks: {}, bracket: { F: "seed12" } },
        ],
      }),
      { simulations: 4000 }
    );
    const chalk = result.participants.find((p) => p.id === "chalk");
    const longshot = result.participants.find((p) => p.id === "longshot");
    expect(chalk?.winChance).toBeGreaterThan(longshot?.winChance ?? 1);
    expect(chalk?.maxPoints).toBe(45);
    // 11 bracket slots still to play
    expect(result.remainingGames).toBe(11);
  });

  test("is repeatable", () => {
    const g = game("a", { homeSpread: -3 });
    const data = input({
      games: [g],
      participants: [
        { id: "p1", name: "One", picks: { a: g.homeTeamId }, bracket: {} },
        { id: "p2", name: "Two", picks: { a: g.awayTeamId }, bracket: {} },
      ],
    });
    expect(simulate(data, { simulations: 1000 })).toEqual(
      simulate(data, { simulations: 1000 })
    );
  });
});

describe("replay", () => {
  test("ranks share ties", () => {
    expect(rankScores([10, 20, 20, 5])).toEqual([3, 1, 1, 4]);
  });

  test("tracks running points and ranks game by game", () => {
    const g = (id: string, day: number, homeWon: boolean) => ({
      id,
      name: `${id} Bowl`,
      startDate: new Date(`2026-12-${day}T00:00:00Z`),
      homeTeamId: `${id}H`,
      awayTeamId: `${id}A`,
      homeTeamName: "Home",
      awayTeamName: "Away",
      homeScore: homeWon ? 21 : 7,
      awayScore: homeWon ? 7 : 21,
      homePointValue: 10,
      awayPointValue: 15,
    });
    // Out of order on purpose: the replay sorts by kickoff.
    const games = [g("second", 21, false), g("first", 20, true)];
    const picks = new Map([
      ["a", new Map([["first", "firstH"]])],
      ["b", new Map([["second", "secondA"]])],
    ]);
    const replay = buildReplay(
      games,
      [
        { id: "a", name: "A" },
        { id: "b", name: "B" },
      ],
      picks
    );
    expect(replay.games.map((x) => x.id)).toEqual(["first", "second"]);
    expect(replay.people[0]).toMatchObject({ points: [10, 10], ranks: [1, 2] });
    expect(replay.people[1]).toMatchObject({ points: [0, 15], ranks: [2, 1] });
  });
});
