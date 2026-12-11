import type { CFBDLine } from "server/datasources/college-football-data-api";

// Sportsbooks to trust first when several post a line for the same game.
const PROVIDER_ORDER = ["DraftKings", "ESPN Bet", "Bovada", "consensus"];

/** The home team's spread from CFBD lines, or null if none is posted. */
export const pickHomeSpread = (
  lines: CFBDLine[] | undefined
): number | null => {
  const withSpread = (lines ?? []).filter(
    (l): l is CFBDLine & { spread: number } =>
      typeof l.spread === "number" && Number.isFinite(l.spread)
  );
  if (!withSpread.length) {
    return null;
  }
  const rank = (p: string) => {
    const i = PROVIDER_ORDER.findIndex(
      (name) => name.toLowerCase() === p.toLowerCase()
    );
    return i === -1 ? PROVIDER_ORDER.length : i;
  };
  const [best] = [...withSpread].sort(
    (a, b) => rank(a.provider) - rank(b.provider)
  );
  return best?.spread ?? null;
};

/**
 * A team's spread as people read it: "-7.5" (favored), "+7.5" (underdog),
 * "PK" (pick 'em). Null when no line is posted.
 */
export const formatTeamSpread = (
  homeSpread: number | null | undefined,
  isHome: boolean
): string | null => {
  if (homeSpread === null || homeSpread === undefined) {
    return null;
  }
  const s = isHome ? homeSpread : -homeSpread;
  if (s === 0) {
    return "PK";
  }
  return s > 0 ? `+${s}` : `${s}`;
};
