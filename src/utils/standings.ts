/** What decides someone's place in the standings. */
export interface Standing {
  name: string;
  points?: number;
  possibleTotal?: number;
  /** Points from games in progress if they ended now. */
  livePoints: number;
}

/**
 * Standings order: points, then potential points, then name, so ties land
 * in the same place on every page. `projecting` counts live points too
 * ("If scores hold").
 */
export const compareStandings =
  (projecting: boolean) =>
  (a: Standing, b: Standing): number => {
    const score = (s: Standing) =>
      (s.points ?? 0) + (projecting ? s.livePoints : 0);
    return (
      score(b) - score(a) ||
      (b.possibleTotal ?? 0) - (a.possibleTotal ?? 0) ||
      a.name.localeCompare(b.name)
    );
  };

export interface OverallRank {
  now: number;
  /** If every live score holds. */
  projected: number;
}

/** Everyone's place in the full standings, by id. */
export const overallRanks = (
  players: readonly (Standing & { id: string })[]
): Map<string, OverallRank> => {
  const places = (projecting: boolean) =>
    new Map(
      [...players]
        .sort(compareStandings(projecting))
        .map((p, i) => [p.id, i + 1])
    );
  const now = places(false);
  const projected = places(true);
  return new Map(
    players.map((p) => [
      p.id,
      { now: now.get(p.id) ?? 0, projected: projected.get(p.id) ?? 0 },
    ])
  );
};

interface TeamInput {
  name: string;
  members: readonly {
    participant: {
      seasonScores: readonly { points: number; possiblePoints: number }[];
    };
  }[];
}

export type RankedTeam<T> = T & {
  place: number;
  total: number;
  average: number;
  possibleAverage: number;
};

/** Teams in order of average score per member, with their totals. */
export const rankTeams = <T extends TeamInput>(
  teams: readonly T[]
): RankedTeam<T>[] =>
  teams
    .map((t) => {
      const scores = t.members.flatMap((m) => m.participant.seasonScores);
      const total = scores.reduce((sum, s) => sum + s.points, 0);
      const possible = scores.reduce((sum, s) => sum + s.possiblePoints, 0);
      const size = t.members.length || 1;
      return {
        ...t,
        total,
        average: total / size,
        possibleAverage: possible / size,
      };
    })
    .sort((a, b) => b.average - a.average || a.name.localeCompare(b.name))
    .map((t, i) => ({ ...t, place: i + 1 }));

export const round2 = (n: number) => Math.round(n * 100) / 100;

/** 1st, 2nd, 3rd, 4th, 11th, 21st... */
export const ordinal = (n: number): string => {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${suffix}`;
};
