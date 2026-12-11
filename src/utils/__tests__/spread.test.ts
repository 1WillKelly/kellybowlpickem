import { formatTeamSpread, pickHomeSpread } from "utils/spread";

describe("spreads", () => {
  test("prefers DraftKings, skips books without a number", () => {
    expect(
      pickHomeSpread([
        { provider: "Bovada", spread: -6.5 },
        { provider: "teamrankings", spread: null },
        { provider: "DraftKings", spread: -7 },
      ])
    ).toBe(-7);
    expect(pickHomeSpread([{ provider: "numberfire", spread: 3 }])).toBe(3);
    expect(pickHomeSpread([{ provider: "x", spread: null }])).toBeNull();
    expect(pickHomeSpread(undefined)).toBeNull();
  });

  test("formats from each team's side", () => {
    expect(formatTeamSpread(-7.5, true)).toBe("-7.5");
    expect(formatTeamSpread(-7.5, false)).toBe("+7.5");
    expect(formatTeamSpread(0, true)).toBe("PK");
    expect(formatTeamSpread(null, true)).toBeNull();
  });
});
