/**
 * 12-team College Football Playoff bracket.
 *
 * Participants pick a winner for every slot before the first playoff game.
 * Later slots are filled from their own earlier picks (like a March Madness
 * bracket). The final ("F") is stored as the ParticipantChampionshipPick.
 *
 *   First Round      Quarterfinal     Semifinal   Final
 *   FR1  #8 v #9  -> QF1  #1 v FR1 \
 *   FR2  #5 v #12 -> QF2  #4 v FR2 /  SF1 \
 *   FR3  #7 v #10 -> QF3  #2 v FR3 \       F
 *   FR4  #6 v #11 -> QF4  #3 v FR4 /  SF2 /
 */
export type BracketRound =
  | "first-round"
  | "quarterfinal"
  | "semifinal"
  | "final";

export type BracketSlot =
  | "FR1"
  | "FR2"
  | "FR3"
  | "FR4"
  | "QF1"
  | "QF2"
  | "QF3"
  | "QF4"
  | "SF1"
  | "SF2"
  | "F";

type Source = { seed: number } | { winnerOf: BracketSlot };

export interface BracketSlotDef {
  slot: BracketSlot;
  round: BracketRound;
  sources: [Source, Source];
}

export const BRACKET: readonly BracketSlotDef[] = [
  { slot: "FR1", round: "first-round", sources: [{ seed: 8 }, { seed: 9 }] },
  { slot: "FR2", round: "first-round", sources: [{ seed: 5 }, { seed: 12 }] },
  { slot: "FR3", round: "first-round", sources: [{ seed: 7 }, { seed: 10 }] },
  { slot: "FR4", round: "first-round", sources: [{ seed: 6 }, { seed: 11 }] },
  {
    slot: "QF1",
    round: "quarterfinal",
    sources: [{ seed: 1 }, { winnerOf: "FR1" }],
  },
  {
    slot: "QF2",
    round: "quarterfinal",
    sources: [{ seed: 4 }, { winnerOf: "FR2" }],
  },
  {
    slot: "QF3",
    round: "quarterfinal",
    sources: [{ seed: 2 }, { winnerOf: "FR3" }],
  },
  {
    slot: "QF4",
    round: "quarterfinal",
    sources: [{ seed: 3 }, { winnerOf: "FR4" }],
  },
  {
    slot: "SF1",
    round: "semifinal",
    sources: [{ winnerOf: "QF1" }, { winnerOf: "QF2" }],
  },
  {
    slot: "SF2",
    round: "semifinal",
    sources: [{ winnerOf: "QF3" }, { winnerOf: "QF4" }],
  },
  {
    slot: "F",
    round: "final",
    sources: [{ winnerOf: "SF1" }, { winnerOf: "SF2" }],
  },
];

export const BRACKET_ROUNDS: { round: BracketRound; label: string }[] = [
  { round: "first-round", label: "First Round" },
  { round: "quarterfinal", label: "Quarterfinals" },
  { round: "semifinal", label: "Semifinals" },
  { round: "final", label: "National Championship" },
];

export const BRACKET_SLOTS = BRACKET.map((b) => b.slot);
/** Slots stored as ParticipantBracketPick rows (the final is the champion pick). */
export const NON_FINAL_SLOTS = BRACKET_SLOTS.filter((s) => s !== "F");

export const isBracketSlot = (s: string): s is BracketSlot =>
  (BRACKET_SLOTS as string[]).includes(s);

const slotDef = (slot: BracketSlot): BracketSlotDef => {
  const def = BRACKET.find((b) => b.slot === slot);
  if (!def) throw new Error(`Unknown bracket slot ${slot}`);
  return def;
};

export const slotLabel = (slot: BracketSlot): string => {
  const def = slotDef(slot);
  if (def.round === "final") return "National Championship";
  const roundLabel = BRACKET_ROUNDS.find((r) => r.round === def.round)?.label;
  return `${roundLabel?.replace(/s$/, "")} ${slot.slice(-1)}`;
};

/** seed -> teamId */
export type Seeds = Record<number, string>;
/** slot -> teamId */
export type BracketPicks = Partial<Record<BracketSlot, string>>;

/**
 * The two teams in a slot given the seeds and the participant's picks. A side
 * is null until the feeding slot has been picked.
 */
export const slotTeams = (
  slot: BracketSlot,
  seeds: Seeds,
  picks: BracketPicks
): [string | null, string | null] => {
  const resolve = (source: Source): string | null =>
    "seed" in source
      ? seeds[source.seed] ?? null
      : picks[source.winnerOf] ?? null;
  const [a, b] = slotDef(slot).sources;
  return [resolve(a), resolve(b)];
};

/** Human description of a side that isn't known yet, e.g. "Winner of #8 / #9". */
export const sourceLabel = (slot: BracketSlot, side: 0 | 1): string => {
  const source = slotDef(slot).sources[side];
  if ("seed" in source) return `#${source.seed} seed`;
  const feeder = slotDef(source.winnerOf);
  if (feeder.round === "first-round") {
    const seeds = feeder.sources.map((s) => ("seed" in s ? `#${s.seed}` : "?"));
    return `Winner of ${seeds.join(" / ")}`;
  }
  return `Winner of ${slotLabel(source.winnerOf)}`;
};

/**
 * Drops picks that are no longer possible (e.g. after changing an earlier
 * round). Walks the bracket in order so removals cascade.
 */
export const prunePicks = (
  seeds: Seeds,
  picks: BracketPicks
): { picks: BracketPicks; removed: BracketSlot[] } => {
  const result: BracketPicks = { ...picks };
  const removed: BracketSlot[] = [];
  for (const { slot } of BRACKET) {
    const picked = result[slot];
    if (!picked) continue;
    const teams = slotTeams(slot, seeds, result);
    if (!teams.includes(picked)) {
      delete result[slot];
      removed.push(slot);
    }
  }
  return { picks: result, removed };
};

/** Which quarterfinal "pod" a seed plays in. */
const SEED_POD: Record<number, 1 | 2 | 3 | 4> = {
  1: 1,
  8: 1,
  9: 1,
  4: 2,
  5: 2,
  12: 2,
  2: 3,
  7: 3,
  10: 3,
  3: 4,
  6: 4,
  11: 4,
};

/**
 * Maps a real playoff matchup to its bracket slot using the seeds of the
 * teams playing. Returns null if the teams aren't seeded.
 */
export const slotForMatchup = (
  round: "first-round" | "quarterfinal" | "semifinal" | "championship",
  homeTeamId: string,
  awayTeamId: string,
  seeds: Seeds
): BracketSlot | null => {
  if (round === "championship") return "F";
  const seedOf = (teamId: string) => {
    const entry = Object.entries(seeds).find(([, id]) => id === teamId);
    return entry ? Number(entry[0]) : null;
  };
  const known = [seedOf(homeTeamId), seedOf(awayTeamId)].filter(
    (s): s is number => s !== null
  );
  const pod = known.map((s) => SEED_POD[s]).find((p) => p !== undefined);
  if (!pod) return null;
  if (round === "first-round") return `FR${pod}` as BracketSlot;
  if (round === "quarterfinal") return `QF${pod}` as BracketSlot;
  return pod <= 2 ? "SF1" : "SF2";
};
