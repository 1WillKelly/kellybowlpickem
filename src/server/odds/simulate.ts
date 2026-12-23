/**
 * Win odds by simulation: play out every remaining game thousands of times
 * and count how often each person finishes first.
 *
 * Pure: everything it needs comes in as plain data, so it's easy to test.
 * See load.ts for how the data is read from the database.
 */
import { BRACKET, type BracketPicks, type BracketSlot } from "utils/bracket";

/** Standard deviation of a college football final margin, in points. */
export const MARGIN_SD = 15;
/** A typical bowl over/under: games expected to score this much get MARGIN_SD. */
export const TYPICAL_TOTAL = 55;

/**
 * How unpredictable a game's margin is. More expected scoring means more
 * possessions and more swing: the spread of outcomes grows with the square
 * root of the over/under (a 40-point game ~12.8, a 70-point game ~16.9).
 * Totals are clamped so one odd line can't produce extreme odds.
 */
export const marginSd = (overUnder: number | null | undefined): number => {
  if (overUnder === null || overUnder === undefined || !(overUnder > 0)) {
    return MARGIN_SD;
  }
  const total = Math.min(80, Math.max(35, overUnder));
  return MARGIN_SD * Math.sqrt(total / TYPICAL_TOTAL);
};
/** Elo-style points per seed line for playoff games with no line yet. */
const ELO_PER_SEED = 25;

export interface SimGame {
  id: string;
  name: string;
  homeTeamId: string;
  awayTeamId: string;
  homeTeamName: string;
  awayTeamName: string;
  completed: boolean;
  homeScore: number | null;
  awayScore: number | null;
  homeSpread: number | null;
  /** Expected total points; null when no over/under is posted. */
  overUnder?: number | null;
  liveState: string | null;
  liveDetail: string | null;
  homePointValue: number | null;
  awayPointValue: number | null;
  startDate: Date;
}

export interface SimPlayoffGame extends SimGame {
  slot: BracketSlot;
}

export interface SimParticipant {
  id: string;
  name: string;
  /** Picks on regular games (and playoff games we couldn't place in the bracket): gameId -> teamId */
  picks: Record<string, string>;
  bracket: BracketPicks;
}

export interface SimInput {
  /** Every game except the ones placed in the bracket. */
  games: SimGame[];
  /** Real playoff games, placed in bracket slots. */
  playoffGames: SimPlayoffGame[];
  /** seed -> teamId */
  seeds: Record<number, string>;
  teamNames: Record<string, string>;
  /** Points for a correct pick in a slot with no real game yet. */
  slotFallbackPoints: {
    quarterfinal: number;
    semifinal: number;
    final: number;
    /** Per-side quarterfinal points: the bye team vs the other side. */
    quarterfinalSides?: Partial<
      Record<
        BracketSlot,
        { byeTeamId?: string; bye: number; challenger: number }
      >
    >;
  };
  participants: SimParticipant[];
}

export interface RootFor {
  /** A game id, or a bracket slot for a playoff game not scheduled yet. */
  key: string;
  label: string;
  teamId: string;
  teamName: string;
  /** Win chance if this team wins, minus win chance if it loses. */
  swing: number;
}

export interface ParticipantOdds {
  id: string;
  name: string;
  points: number;
  maxPoints: number;
  /** 0..1, ties for first split the win. */
  winChance: number;
  /** 0..1, finishing in the top 3 (ties included). */
  podiumChance: number;
  expectedPoints: number;
  /**
   * Can't catch the leader's current total even if every remaining pick of
   * theirs hits. (Someone can also be out without this being true; then
   * their win chance just shows as 0.)
   */
  eliminated: boolean;
  rootFor: RootFor[];
}

export interface OddsResult {
  simulations: number;
  remainingGames: number;
  participants: ParticipantOdds[];
}

// --- probability model ---------------------------------------------------

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, error < 1.5e-7). */
export const normalCdf = (x: number): number => {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-z * z);
  return x >= 0 ? (1 + y) / 2 : (1 - y) / 2;
};

/**
 * Share of a game still to play, from ESPN's short status: "Q3 7:42" ->
 * (15 + 7.7) / 60. Halftime is 0.5; overtime is treated as nearly over.
 */
export const fractionRemaining = (detail: string | null): number | null => {
  if (!detail) return null;
  if (/half/i.test(detail)) return 0.5;
  if (/OT/i.test(detail)) return 0.05;
  const end = detail.match(/end of (\d)/i);
  if (end) return Math.max(0, (4 - Number(end[1])) / 4);
  const m = detail.match(/Q(\d)\s+(\d{1,2}):(\d{2})/i);
  if (!m) return null;
  const quarter = Number(m[1]);
  const minutes = Number(m[2]) + Number(m[3]) / 60;
  const left = (4 - quarter) * 15 + minutes;
  return Math.min(1, Math.max(0, left / 60));
};

/**
 * Chance the home team wins. Before kickoff it's from the spread (a 7-point
 * favorite wins about 68%). During a game, the current margin counts more as
 * time runs out.
 */
export const homeWinChance = (
  g: Pick<
    SimGame,
    | "homeSpread"
    | "overUnder"
    | "liveState"
    | "liveDetail"
    | "homeScore"
    | "awayScore"
  >
): number => {
  // homeSpread is from the home side: -7 means home favored by 7
  const expected = g.homeSpread === null ? 0 : -g.homeSpread;
  const sd = marginSd(g.overUnder);
  if (g.liveState === "in" && g.homeScore !== null && g.awayScore !== null) {
    const margin = g.homeScore - g.awayScore;
    const f = fractionRemaining(g.liveDetail) ?? 0.5;
    if (f <= 0.001) return margin > 0 ? 1 : margin < 0 ? 0 : 0.5;
    return normalCdf((margin + expected * f) / (sd * Math.sqrt(f)));
  }
  if (g.homeSpread === null) return 0.5;
  return normalCdf(expected / sd);
};

/** For playoff games with no line yet: better seeds win more often. */
export const seedWinChance = (seed: number, otherSeed: number): number =>
  1 / (1 + Math.pow(10, ((seed - otherSeed) * ELO_PER_SEED) / 400));

// --- simulation ----------------------------------------------------------

/** Small, fast, seeded RNG so the numbers don't jump on every refresh. */
const mulberry32 = (seed: number) => () => {
  let t = (seed += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const winnerOf = (g: SimGame): string | null => {
  if (!g.completed || g.homeScore === null || g.awayScore === null) return null;
  if (g.homeScore === g.awayScore) return null;
  return g.homeScore > g.awayScore ? g.homeTeamId : g.awayTeamId;
};

const valueFor = (g: SimGame, teamId: string): number =>
  (teamId === g.homeTeamId ? g.homePointValue : g.awayPointValue) ?? 0;

interface Event {
  key: string;
  label: string;
}

export const simulate = (
  input: SimInput,
  { simulations = 10000, seed = 1 } = {}
): OddsResult => {
  const rand = mulberry32(seed);
  const people = input.participants;
  const n = people.length;
  const seedOf: Record<string, number> = {};
  for (const [s, team] of Object.entries(input.seeds)) seedOf[team] = Number(s);

  // Points already won, and everything still to play.
  const base = new Float64Array(n);
  const maxPoints = new Float64Array(n);
  const openGames: SimGame[] = [];
  for (const g of input.games) {
    const w = winnerOf(g);
    if (w) {
      people.forEach((p, i) => {
        if (p.picks[g.id] === w) base[i] = (base[i] ?? 0) + valueFor(g, w);
      });
    } else {
      openGames.push(g);
    }
  }
  const playoffBySlot = new Map<BracketSlot, SimPlayoffGame>();
  for (const g of input.playoffGames) playoffBySlot.set(g.slot, g);

  const slotPoints = (slot: BracketSlot, team: string): number => {
    const real = playoffBySlot.get(slot);
    if (real && (team === real.homeTeamId || team === real.awayTeamId)) {
      const v = valueFor(real, team);
      if (v) return v;
    }
    const round = BRACKET.find((b) => b.slot === slot)?.round;
    const sides = input.slotFallbackPoints.quarterfinalSides?.[slot];
    if (round === "quarterfinal" && sides) {
      return team === sides.byeTeamId ? sides.bye : sides.challenger;
    }
    return round === "quarterfinal"
      ? input.slotFallbackPoints.quarterfinal
      : round === "semifinal"
      ? input.slotFallbackPoints.semifinal
      : round === "final"
      ? input.slotFallbackPoints.final
      : 0;
  };

  // Bracket slots already decided count now; the rest are simulated.
  // No seeds and no playoff games: there's no bracket to play.
  const bracketInPlay =
    Object.keys(input.seeds).length === 12 || input.playoffGames.length > 0;
  const decided = new Map<BracketSlot, string>();
  const openSlots: BracketSlot[] = [];
  for (const def of BRACKET) {
    const real = playoffBySlot.get(def.slot);
    const w = real ? winnerOf(real) : null;
    if (w) {
      decided.set(def.slot, w);
      people.forEach((p, i) => {
        if (p.bracket[def.slot] === w) {
          base[i] = (base[i] ?? 0) + slotPoints(def.slot, w);
        }
      });
    } else if (bracketInPlay) {
      openSlots.push(def.slot);
    }
  }

  // Best case for each person: every remaining pick of theirs hits.
  people.forEach((p, i) => {
    let max = base[i] ?? 0;
    for (const g of openGames) {
      const t = p.picks[g.id];
      if (t === g.homeTeamId || t === g.awayTeamId) max += valueFor(g, t);
    }
    for (const slot of openSlots) {
      const t = p.bracket[slot];
      if (t) max += slotPoints(slot, t);
    }
    maxPoints[i] = max;
  });
  const leader = Math.max(0, ...Array.from(base));

  // Every outcome we track for "root for": one per open game and slot.
  const events: Event[] = [
    ...openGames.map((g) => ({ key: g.id, label: g.name })),
    ...openSlots.map((slot) => ({
      key: slot,
      label: playoffBySlot.get(slot)?.name ?? slotTitle(slot),
    })),
  ];
  // eventIndex -> teamId -> [times that team won, win share per person]
  const byTeam: Map<string, { count: number; wins: Float64Array }>[] =
    events.map(() => new Map());

  const wins = new Float64Array(n);
  const podium = new Float64Array(n);
  const totalPoints = new Float64Array(n);
  const pts = new Float64Array(n);
  const share = new Float64Array(n);
  const outcome: string[] = new Array(events.length);

  for (let s = 0; s < simulations; s++) {
    pts.set(base);
    let e = 0;
    for (const g of openGames) {
      const home = rand() < homeWinChance(g);
      const w = home ? g.homeTeamId : g.awayTeamId;
      outcome[e++] = w;
      const v = valueFor(g, w);
      for (let i = 0; i < n; i++) {
        if (people[i]?.picks[g.id] === w) pts[i] = (pts[i] ?? 0) + v;
      }
    }
    const winners = new Map(decided);
    for (const slot of openSlots) {
      const w = playSlot(
        slot,
        winners,
        playoffBySlot,
        input.seeds,
        seedOf,
        rand
      );
      outcome[e++] = w ?? "";
      if (!w) continue;
      winners.set(slot, w);
      const v = slotPoints(slot, w);
      for (let i = 0; i < n; i++) {
        if (people[i]?.bracket[slot] === w) pts[i] = (pts[i] ?? 0) + v;
      }
    }

    // First place (ties split it) and top 3.
    let top = -Infinity;
    for (let i = 0; i < n; i++) top = Math.max(top, pts[i] ?? 0);
    let tied = 0;
    for (let i = 0; i < n; i++) if (pts[i] === top) tied++;
    for (let i = 0; i < n; i++) {
      const mine = pts[i] ?? 0;
      share[i] = mine === top ? 1 / tied : 0;
      wins[i] = (wins[i] ?? 0) + (share[i] ?? 0);
      totalPoints[i] = (totalPoints[i] ?? 0) + mine;
      let ahead = 0;
      for (let j = 0; j < n; j++) if ((pts[j] ?? 0) > mine) ahead++;
      if (ahead < 3) podium[i] = (podium[i] ?? 0) + 1;
    }
    for (let k = 0; k < events.length; k++) {
      const team = outcome[k];
      if (!team) continue;
      let row = byTeam[k]?.get(team);
      if (!row) {
        row = { count: 0, wins: new Float64Array(n) };
        byTeam[k]?.set(team, row);
      }
      row.count++;
      for (let i = 0; i < n; i++) {
        const sh = share[i] ?? 0;
        if (sh) row.wins[i] = (row.wins[i] ?? 0) + sh;
      }
    }
  }

  const participants: ParticipantOdds[] = people.map((p, i) => {
    const winChance = (wins[i] ?? 0) / simulations;
    // For each open game: how much better their odds are if one team wins.
    const rootFor: RootFor[] = [];
    events.forEach((ev, k) => {
      const rows = [...(byTeam[k]?.entries() ?? [])];
      if (rows.length < 2) return;
      let best: RootFor | null = null;
      for (const [team, row] of rows) {
        const others = rows.filter(([t]) => t !== team);
        const otherCount = others.reduce((a, [, r]) => a + r.count, 0);
        if (!row.count || !otherCount) continue;
        const ifWin = (row.wins[i] ?? 0) / row.count;
        const ifLose =
          others.reduce((a, [, r]) => a + (r.wins[i] ?? 0), 0) / otherCount;
        const swing = ifWin - ifLose;
        if (!best || swing > best.swing) {
          best = {
            key: ev.key,
            label: ev.label,
            teamId: team,
            teamName: input.teamNames[team] ?? "TBD",
            swing,
          };
        }
      }
      if (best && best.swing > 0.001) rootFor.push(best);
    });
    rootFor.sort((a, b) => b.swing - a.swing);
    return {
      id: p.id,
      name: p.name,
      points: base[i] ?? 0,
      maxPoints: maxPoints[i] ?? 0,
      winChance,
      podiumChance: (podium[i] ?? 0) / simulations,
      expectedPoints: (totalPoints[i] ?? 0) / simulations,
      eliminated: (maxPoints[i] ?? 0) < leader,
      rootFor: rootFor.slice(0, 5),
    };
  });
  participants.sort((a, b) => b.winChance - a.winChance || b.points - a.points);
  return {
    simulations,
    remainingGames: events.length,
    participants,
  };
};

const slotTitle = (slot: BracketSlot): string =>
  slot === "F"
    ? "National Championship"
    : slot.startsWith("SF")
    ? `Semifinal ${slot.slice(-1)}`
    : slot.startsWith("QF")
    ? `Quarterfinal ${slot.slice(-1)}`
    : `First Round ${slot.slice(-1)}`;

/** Plays one open bracket slot, using the real game if it's scheduled. */
const playSlot = (
  slot: BracketSlot,
  winners: Map<BracketSlot, string>,
  playoffBySlot: Map<BracketSlot, SimPlayoffGame>,
  seeds: Record<number, string>,
  seedOf: Record<string, number>,
  rand: () => number
): string | null => {
  const def = BRACKET.find((d) => d.slot === slot);
  if (!def) return null;
  // The teams this simulation sent here.
  const [a, b] = def.sources.map((src) =>
    "seed" in src ? seeds[src.seed] ?? null : winners.get(src.winnerOf) ?? null
  );
  const real = playoffBySlot.get(slot);
  // The real game's line applies only if it's between those same two teams
  // (it may still list a TBD opponent).
  if (
    real &&
    a &&
    b &&
    [real.homeTeamId, real.awayTeamId].includes(a) &&
    [real.homeTeamId, real.awayTeamId].includes(b)
  ) {
    return rand() < homeWinChance(real) ? real.homeTeamId : real.awayTeamId;
  }
  if (!a || !b) return a ?? b ?? null;
  const p = seedWinChance(seedOf[a] ?? 8, seedOf[b] ?? 8);
  return rand() < p ? a : b;
};
