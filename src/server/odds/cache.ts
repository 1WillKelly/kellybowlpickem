import { createHash } from "crypto";
import { type OddsResult, type SimInput, simulate } from "./simulate";

/** JSON with object keys sorted, so the same data always hashes the same. */
const stable = (v: unknown): string => {
  if (v instanceof Date) return JSON.stringify(v.toISOString());
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v)
      .sort()
      .map(
        (k) =>
          `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`
      )
      .join(",")}}`;
  }
  return JSON.stringify(v) ?? "null";
};

export const fingerprint = (sim: SimInput) =>
  createHash("sha1").update(stable(sim)).digest("hex");

export interface CachedOdds extends OddsResult {
  /** Any game in progress? The page only keeps polling while one is. */
  live: boolean;
  computedAt: Date;
}

// The simulation is seeded, so the same input always gives the same answer:
// a result stays good until a score, line, clock or pick changes. Keep the
// last few around so flipping between states never re-runs one.
const MAX_ENTRIES = 8;
const cache = new Map<string, CachedOdds>();

export const cachedOdds = (sim: SimInput, simulations = 10000): CachedOdds => {
  const key = `${simulations}:${fingerprint(sim)}`;
  const hit = cache.get(key);
  if (hit) {
    // Refresh its spot as most recently used.
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const result: CachedOdds = {
    ...simulate(sim, { simulations }),
    live: [...sim.games, ...sim.playoffGames].some(
      (g) => g.liveState === "in" && !g.completed
    ),
    computedAt: new Date(),
  };
  cache.set(key, result);
  while (cache.size > MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
  return result;
};

/** For tests. */
export const clearOddsCache = () => cache.clear();
