export interface LiveMatchup {
  liveState: string | null;
  completed: boolean;
  homeTeamId: string;
  awayTeamId: string;
  homeScore: number | null;
  awayScore: number | null;
  homePointValue: number | null;
  awayPointValue: number | null;
}

export const isLive = (
  m: Pick<LiveMatchup, "liveState" | "completed" | "homeScore" | "awayScore">
): boolean =>
  !m.completed &&
  m.liveState === "in" &&
  m.homeScore !== null &&
  m.awayScore !== null;

/** How a pick is doing in a game in progress, or null if it isn't on. */
export const livePickStatus = (
  teamId: string,
  m: LiveMatchup
): "winning" | "losing" | "tied" | null => {
  if (!isLive(m)) return null;
  if (teamId !== m.homeTeamId && teamId !== m.awayTeamId) return null;
  const home = m.homeScore ?? 0;
  const away = m.awayScore ?? 0;
  if (home === away) return "tied";
  return home > away === (teamId === m.homeTeamId) ? "winning" : "losing";
};

/** Points a pick would earn if its game ended with the current score. */
export const livePickPoints = (teamId: string, m: LiveMatchup): number => {
  if (livePickStatus(teamId, m) !== "winning") return 0;
  return (teamId === m.homeTeamId ? m.homePointValue : m.awayPointValue) ?? 0;
};
