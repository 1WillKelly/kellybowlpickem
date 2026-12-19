/**
 * ESPN's public scoreboard feed: free live scores, no key. It's the data
 * behind espn.com, not an official API, so everything here is defensive:
 * a missing field gives null, never a crash.
 */
const SCOREBOARD_URL =
  "https://site.api.espn.com/apis/site/v2/sports/football/college-football/scoreboard";

export type LiveState = "pre" | "in" | "post";

export interface EspnGame {
  /** ESPN event id; CFBD game ids are the same numbers. */
  id: string;
  startDate: Date | null;
  state: LiveState;
  /** Final (not postponed or canceled). */
  completed: boolean;
  /** "Q3 7:42", "Halftime", "Final", "12/15 - 5:30 PM EST" */
  detail: string | null;
  homeTeamApiId: string | null;
  awayTeamApiId: string | null;
  homeScore: number | null;
  awayScore: number | null;
  /** From the home team's side, like CFBD: negative = home favored. */
  homeSpread: number | null;
  /** Expected total points (the over/under). */
  overUnder: number | null;
  /** Overall season records, e.g. "7-5". */
  homeRecord: string | null;
  awayRecord: string | null;
  /** Team abbreviations, e.g. "TENN". */
  homeAbbr: string | null;
  awayAbbr: string | null;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** ESPN's "7:42 - 3rd" reads better as "Q3 7:42". */
export const formatLiveDetail = (status: any): string | null => {
  const type = status?.type ?? {};
  const short: string | null =
    typeof type.shortDetail === "string" ? type.shortDetail : null;
  if (type.state !== "in") {
    return short;
  }
  const period = num(status?.period);
  const clock: string | null =
    typeof status?.displayClock === "string" ? status.displayClock : null;
  if (/half/i.test(short ?? "")) {
    return "Halftime";
  }
  if (period && clock) {
    return period > 4
      ? `OT${period > 5 ? period - 4 : ""}`
      : `Q${period} ${clock}`;
  }
  return short;
};

/** A team's overall record ("7-5") from ESPN's competitor records. */
export const overallRecord = (competitor: any): string | null => {
  const records: any[] = Array.isArray(competitor?.records)
    ? competitor.records
    : [];
  const summary = (records.find((r) => r?.type === "total") ?? records[0])
    ?.summary;
  return typeof summary === "string" && /^\d+-\d+(-\d+)?$/.test(summary)
    ? summary
    : null;
};

const abbr = (competitor: any): string | null => {
  const a = competitor?.team?.abbreviation;
  return typeof a === "string" && a.trim() && a.trim() !== "TBD"
    ? a.trim()
    : null;
};

export const parseScoreboard = (json: any): EspnGame[] => {
  const events: any[] = Array.isArray(json?.events) ? json.events : [];
  const games: EspnGame[] = [];
  for (const e of events) {
    const c = e?.competitions?.[0];
    if (!c || e?.id === undefined) continue;
    const competitors: any[] = Array.isArray(c.competitors)
      ? c.competitors
      : [];
    const home = competitors.find((t) => t?.homeAway === "home");
    const away = competitors.find((t) => t?.homeAway === "away");
    const state: LiveState =
      c.status?.type?.state === "in"
        ? "in"
        : c.status?.type?.state === "post"
        ? "post"
        : "pre";
    const started = state !== "pre";
    // Undecided teams ("TBD") have negative ids
    const teamId = (t: any) => {
      const id = t?.team?.id;
      return id === undefined || id === null || String(id).startsWith("-")
        ? null
        : String(id);
    };
    const odds: any[] = Array.isArray(c.odds) ? c.odds : [];
    const spread =
      odds.map((o) => num(o?.spread)).find((s) => s !== null) ?? null;
    const overUnder =
      odds.map((o) => num(o?.overUnder)).find((t) => t !== null) ?? null;
    games.push({
      id: String(e.id),
      startDate: e.date ? new Date(e.date) : null,
      state,
      completed: state === "post" && c.status?.type?.completed === true,
      detail: formatLiveDetail(c.status),
      homeTeamApiId: teamId(home),
      awayTeamApiId: teamId(away),
      homeScore: started ? num(home?.score) : null,
      awayScore: started ? num(away?.score) : null,
      homeSpread: spread,
      overUnder,
      homeRecord: overallRecord(home),
      awayRecord: overallRecord(away),
      homeAbbr: abbr(home),
      awayAbbr: abbr(away),
    });
  }
  return games;
};
/* eslint-enable @typescript-eslint/no-explicit-any */

/** All FBS postseason games. Throws on a network error or timeout. */
export const fetchPostseasonScoreboard = async (
  year: number,
  timeoutMs = 4000
): Promise<EspnGame[]> => {
  const url = `${SCOREBOARD_URL}?dates=${year}&seasontype=3&groups=80&limit=300`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(`ESPN scoreboard: HTTP ${res.status}`);
  }
  return parseScoreboard(await res.json());
};
