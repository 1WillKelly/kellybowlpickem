import { teamAbbr } from "../team-abbr";

describe("teamAbbr", () => {
  test("prefers ESPN's abbreviation", () => {
    expect(teamAbbr({ name: "Tennessee", abbreviation: "TENN" })).toBe("TENN");
  });
  test("falls back to a short name", () => {
    expect(teamAbbr({ name: "Iowa" })).toBe("IOWA");
    expect(teamAbbr({ name: "Tennessee" })).toBe("TENN");
    expect(teamAbbr({ name: "Texas Tech" })).toBe("TT");
    expect(teamAbbr({ name: "University of Miami (FL)" })).toBe("UM");
  });
});
