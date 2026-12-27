import {
  compareStandings,
  ordinal,
  overallRanks,
  rankTeams,
} from "../standings";

const player = (
  id: string,
  points: number,
  possibleTotal: number,
  livePoints = 0
) => ({ id, name: id, points, possibleTotal, livePoints });

describe("standings order", () => {
  test("points, then potential, then name", () => {
    const list = [
      player("Zed", 10, 50),
      player("Amy", 10, 50),
      player("Bob", 10, 60),
      player("Cal", 20, 20),
    ];
    expect(list.sort(compareStandings(false)).map((p) => p.name)).toEqual([
      "Cal",
      "Bob",
      "Amy",
      "Zed",
    ]);
  });

  test("overall places, now and if live scores hold", () => {
    const ranks = overallRanks([
      player("a", 30, 100),
      player("b", 25, 100, 10),
      player("c", 20, 100),
    ]);
    expect(ranks.get("a")).toEqual({ now: 1, projected: 2 });
    expect(ranks.get("b")).toEqual({ now: 2, projected: 1 });
    expect(ranks.get("c")).toEqual({ now: 3, projected: 3 });
  });
});

describe("team standings", () => {
  const team = (name: string, ...scores: ([number, number] | null)[]) => ({
    name,
    members: scores.map((s) => ({
      participant: {
        seasonScores: s ? [{ points: s[0], possiblePoints: s[1] }] : [],
      },
    })),
  });

  test("ranked by average per member, not total", () => {
    const [first, second] = rankTeams([
      team("Big", [10, 40], [20, 60], [30, 80]),
      team("Small", [25, 50]),
    ]);
    expect(first).toMatchObject({ name: "Small", place: 1, average: 25 });
    expect(second).toMatchObject({
      name: "Big",
      place: 2,
      total: 60,
      average: 20,
      possibleAverage: 60,
    });
  });

  test("a member without a score counts as zero; an empty team is fine", () => {
    const ranked = rankTeams([team("Empty"), team("Half", [20, 40], null)]);
    expect(ranked).toMatchObject([
      { name: "Half", average: 10, possibleAverage: 20 },
      { name: "Empty", average: 0 },
    ]);
  });

  test("ordinals", () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 53, 111].map(ordinal)).toEqual([
      "1st",
      "2nd",
      "3rd",
      "4th",
      "11th",
      "12th",
      "13th",
      "21st",
      "22nd",
      "53rd",
      "111th",
    ]);
  });
});
