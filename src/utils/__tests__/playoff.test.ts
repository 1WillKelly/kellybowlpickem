import { playoffRound } from "../playoff";
import { teamLogoUrl } from "../team-logo";

describe("playoffRound", () => {
  test.each([
    ["College Football Playoff First Round Game", "first-round"],
    ["CFP First Round - Game 1", "first-round"],
    ["College Football Playoff Quarterfinal at the Rose Bowl", "quarterfinal"],
    ["CFP Quarterfinal - Peach Bowl", "quarterfinal"],
    ["Capital One Orange Bowl - CFP Semifinal", "semifinal"],
    ["CFP National Championship", "championship"],
    ["Duke's Mayo Bowl", null],
    ["Cricket Celebration Bowl", null],
  ])("%s -> %s", (name, round) => {
    expect(playoffRound({ name })).toBe(round);
  });

  test("isChampionship flag wins", () => {
    expect(playoffRound({ name: "Anything", isChampionship: true })).toBe(
      "championship"
    );
  });
});

describe("teamLogoUrl", () => {
  test("prefers stored logo, falls back to ESPN by numeric id", () => {
    expect(teamLogoUrl({ name: "A", logo: "http://x/a.png", apiId: "1" })).toBe(
      "https://x/a.png"
    );
    expect(teamLogoUrl({ name: "B", logo: null, apiId: "2754" })).toBe(
      "https://a.espncdn.com/i/teamlogos/ncaa/500/2754.png"
    );
    expect(
      teamLogoUrl({ name: "TBD", logo: null, apiId: "placeholder-2026-x-home" })
    ).toBeNull();
  });
});
