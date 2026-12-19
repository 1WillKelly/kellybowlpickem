/**
 * The Replay: everyone's rank after each finished game, in the order the
 * games were played, so the standings can be animated like a race replay.
 */
export interface ReplayGame {
  id: string;
  name: string;
  startDate: Date;
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  homePointValue: number | null;
  awayPointValue: number | null;
}

export interface ReplayPerson {
  id: string;
  name: string;
  /** Running total after each game. */
  points: number[];
  /** Rank after each game: 1 is first, ties share a rank (1, 2, 2, 4). */
  ranks: number[];
}

export interface Replay {
  games: {
    id: string;
    name: string;
    startDate: Date;
    winnerName: string;
    score: string;
  }[];
  people: ReplayPerson[];
}

/** Standard competition ranking: ties share the best rank. */
export const rankScores = (scores: number[]): number[] =>
  scores.map((s) => 1 + scores.filter((o) => o > s).length);

export const buildReplay = (
  games: ReplayGame[],
  people: { id: string; name: string }[],
  /** participantId -> gameId -> teamId */
  picks: Map<string, Map<string, string>>
): Replay => {
  const played = games
    .filter((g) => g.homeScore !== g.awayScore)
    .sort(
      (a, b) =>
        a.startDate.getTime() - b.startDate.getTime() ||
        a.name.localeCompare(b.name)
    );
  const totals = people.map(() => 0);
  const points: number[][] = people.map(() => []);
  const ranks: number[][] = people.map(() => []);
  for (const g of played) {
    const homeWon = g.homeScore > g.awayScore;
    const winner = homeWon ? g.homeTeamId : g.awayTeamId;
    const value = (homeWon ? g.homePointValue : g.awayPointValue) ?? 0;
    people.forEach((p, i) => {
      if (picks.get(p.id)?.get(g.id) === winner) {
        totals[i] = (totals[i] ?? 0) + value;
      }
      points[i]?.push(totals[i] ?? 0);
    });
    const r = rankScores(totals);
    people.forEach((_, i) => ranks[i]?.push(r[i] ?? 0));
  }
  return {
    games: played.map((g) => {
      const homeWon = g.homeScore > g.awayScore;
      return {
        id: g.id,
        name: g.name,
        startDate: g.startDate,
        winnerName: homeWon ? g.homeTeamName : g.awayTeamName,
        score: homeWon
          ? `${g.homeTeamName} ${g.homeScore}, ${g.awayTeamName} ${g.awayScore}`
          : `${g.awayTeamName} ${g.awayScore}, ${g.homeTeamName} ${g.homeScore}`,
      };
    }),
    people: people.map((p, i) => ({
      ...p,
      points: points[i] ?? [],
      ranks: ranks[i] ?? [],
    })),
  };
};
