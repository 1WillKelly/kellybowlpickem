import {
  BRACKET_SLOTS,
  prunePicks,
  slotForMatchup,
  slotTeams,
  type BracketPicks,
  type Seeds,
} from "../bracket";

// seed n -> team "tn"
const seeds: Seeds = Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [i + 1, `t${i + 1}`])
);

describe("bracket", () => {
  test("has 11 picks: 4 first round, 4 quarterfinals, 2 semis, final", () => {
    expect(BRACKET_SLOTS).toHaveLength(11);
  });

  test("first round pairs 8v9, 5v12, 7v10, 6v11; top seeds wait", () => {
    expect(slotTeams("FR1", seeds, {})).toEqual(["t8", "t9"]);
    expect(slotTeams("FR2", seeds, {})).toEqual(["t5", "t12"]);
    expect(slotTeams("FR3", seeds, {})).toEqual(["t7", "t10"]);
    expect(slotTeams("FR4", seeds, {})).toEqual(["t6", "t11"]);
    expect(slotTeams("QF1", seeds, {})).toEqual(["t1", null]);
    expect(slotTeams("QF1", seeds, { FR1: "t9" })).toEqual(["t1", "t9"]);
  });

  test("changing an early pick clears only the picks that depended on it", () => {
    const picks: BracketPicks = {
      FR1: "t9",
      FR2: "t5",
      QF1: "t9",
      QF2: "t4",
      SF1: "t9",
      FR3: "t7",
      QF3: "t2",
      F: "t9",
    };
    const { picks: next, removed } = prunePicks(seeds, {
      ...picks,
      FR1: "t8",
    });
    expect(removed).toEqual(["QF1", "SF1", "F"]);
    expect(next).toEqual({
      FR1: "t8",
      FR2: "t5",
      QF2: "t4",
      FR3: "t7",
      QF3: "t2",
    });
  });

  test("keeps later picks that are still possible", () => {
    const { removed } = prunePicks(seeds, {
      FR1: "t8",
      QF1: "t1",
      SF1: "t1",
      F: "t1",
    });
    expect(removed).toEqual([]);
  });

  test("maps real playoff games to slots by seed", () => {
    expect(slotForMatchup("first-round", "t9", "t8", seeds)).toBe("FR1");
    expect(slotForMatchup("first-round", "t12", "t5", seeds)).toBe("FR2");
    expect(slotForMatchup("quarterfinal", "t3", "t11", seeds)).toBe("QF4");
    expect(slotForMatchup("semifinal", "t4", "t8", seeds)).toBe("SF1");
    expect(slotForMatchup("semifinal", "t2", "t6", seeds)).toBe("SF2");
    expect(slotForMatchup("championship", "t1", "t2", seeds)).toBe("F");
    expect(slotForMatchup("first-round", "x", "y", seeds)).toBeNull();
  });
});
