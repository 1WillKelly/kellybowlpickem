import { PICK_LOCK_MODE } from "server/constants/season-config";
import {
  BRACKET,
  NON_FINAL_SLOTS,
  slotForMatchup,
  type BracketSlot,
  type Seeds,
} from "utils/bracket";
import { playoffRound } from "utils/playoff";

/**
 * Pure helpers behind the admin dashboard. Everything here takes plain data
 * (no Prisma) so it can be unit tested without a database.
 */

export const PLACEHOLDER_API_PREFIX = "placeholder-";
export const SEEDS_REQUIRED = 12;
/** 10 bracket slots + the national champion. */
export const BRACKET_PICKS_TOTAL = NON_FINAL_SLOTS.length + 1;
export const SOON_MS = 48 * 60 * 60 * 1000;

export interface StatsGame {
  id: string;
  apiId: string;
  name: string | null;
  startDate: Date;
  homeTeamId: string;
  awayTeamId: string;
  homePointValue: number | null;
  awayPointValue: number | null;
  completed: boolean;
  homeScore: number | null;
  awayScore: number | null;
  isChampionship: boolean;
}

export type EntryStatus = "complete" | "in-progress" | "not-started";

/** Bowl games are picked one by one; playoff games are covered by the bracket. */
export const splitGames = <G extends StatsGame>(games: readonly G[]) => {
  const bowlGames: G[] = [];
  const playoffGames: G[] = [];
  for (const game of games) {
    if (playoffRound(game) === null) {
      bowlGames.push(game);
    } else {
      playoffGames.push(game);
    }
  }
  const byStart = (a: G, b: G) => a.startDate.getTime() - b.startDate.getTime();
  return {
    bowlGames: bowlGames.sort(byStart),
    playoffGames: playoffGames.sort(byStart),
  };
};

export const firstKickoff = (
  games: readonly Pick<StatsGame, "startDate">[]
): Date | null =>
  games.reduce<Date | null>(
    (min, g) => (min === null || g.startDate < min ? g.startDate : min),
    null
  );

/** When a bowl pick locks (mirrors the entry router's lock rules). */
export const gameLocksAt = (
  game: Pick<StatsGame, "startDate">,
  seasonFirstKickoff: Date | null,
  lockMode: "per-game" | "first-kickoff" = PICK_LOCK_MODE
): Date =>
  lockMode === "first-kickoff" && seasonFirstKickoff
    ? seasonFirstKickoff
    : game.startDate;

export interface BracketLock {
  locksAt: Date | null;
  source: "season" | "first-playoff-game" | null;
}

/** Season.bracketLocksAt, else the first playoff game's kickoff. */
export const bracketLock = (
  seasonBracketLocksAt: Date | null,
  playoffGames: readonly Pick<StatsGame, "startDate">[]
): BracketLock => {
  if (seasonBracketLocksAt) {
    return { locksAt: seasonBracketLocksAt, source: "season" };
  }
  const first = firstKickoff(playoffGames);
  return first
    ? { locksAt: first, source: "first-playoff-game" }
    : { locksAt: null, source: null };
};

export interface EntryPicksInput {
  /** matchupIds the participant picked (bowl games only are counted). */
  pickedMatchupIds: ReadonlySet<string>;
  /** Non-final bracket slots the participant picked. */
  bracketSlots: ReadonlySet<string>;
  hasChampion: boolean;
}

export interface EntryContext {
  bowlGames: readonly Pick<StatsGame, "id" | "startDate">[];
  seasonFirstKickoff: Date | null;
  bracketAvailable: boolean;
  bracketLocksAt: Date | null;
  now: Date;
  lockMode?: "per-game" | "first-kickoff";
}

export interface EntryProgress {
  bowlPicked: number;
  bowlTotal: number;
  /** Bowl games that haven't locked yet. */
  openGames: number;
  openPicked: number;
  /** Bracket slots + champion picked (out of BRACKET_PICKS_TOTAL). */
  bracketPicked: number;
  bracketOpen: boolean;
  /** Picks that can still be made and are missing. */
  missing: number;
  /** Missing picks that lock within the next 48 hours. */
  missingSoon: number;
  /** When the earliest missing pick locks. */
  nextMissingLocksAt: Date | null;
  status: EntryStatus;
}

/**
 * Complete = every bowl game that's still open is picked AND (when the
 * bracket is set up and not locked yet) all 10 bracket slots + champion.
 * Not started = no picks of any kind.
 */
export const entryProgress = (
  picks: EntryPicksInput,
  ctx: EntryContext
): EntryProgress => {
  const now = ctx.now.getTime();
  const soon = now + SOON_MS;
  let bowlPicked = 0;
  let openGames = 0;
  let openPicked = 0;
  let missing = 0;
  let missingSoon = 0;
  let nextMissingLocksAt: Date | null = null;

  const noteMissing = (locksAt: Date | null) => {
    missing += 1;
    if (locksAt) {
      if (locksAt.getTime() <= soon) missingSoon += 1;
      if (!nextMissingLocksAt || locksAt < nextMissingLocksAt) {
        nextMissingLocksAt = locksAt;
      }
    }
  };

  for (const game of ctx.bowlGames) {
    const picked = picks.pickedMatchupIds.has(game.id);
    if (picked) bowlPicked += 1;
    const locksAt = gameLocksAt(game, ctx.seasonFirstKickoff, ctx.lockMode);
    if (locksAt.getTime() > now) {
      openGames += 1;
      if (picked) {
        openPicked += 1;
      } else {
        noteMissing(locksAt);
      }
    }
  }

  const bracketSlotsPicked = NON_FINAL_SLOTS.filter((s) =>
    picks.bracketSlots.has(s)
  ).length;
  const bracketPicked = bracketSlotsPicked + (picks.hasChampion ? 1 : 0);
  const bracketOpen =
    ctx.bracketAvailable &&
    (ctx.bracketLocksAt === null || ctx.bracketLocksAt.getTime() > now);
  if (bracketOpen) {
    for (let i = bracketPicked; i < BRACKET_PICKS_TOTAL; i++) {
      noteMissing(ctx.bracketLocksAt);
    }
  }

  const anyPicks =
    picks.pickedMatchupIds.size > 0 ||
    picks.bracketSlots.size > 0 ||
    picks.hasChampion;
  const status: EntryStatus = !anyPicks
    ? "not-started"
    : missing === 0
    ? "complete"
    : "in-progress";

  return {
    bowlPicked,
    bowlTotal: ctx.bowlGames.length,
    openGames,
    openPicked,
    bracketPicked,
    bracketOpen,
    missing,
    missingSoon,
    nextMissingLocksAt,
    status,
  };
};

export const statusCounts = (
  entries: readonly Pick<EntryProgress, "status">[]
) => {
  const counts = {
    total: entries.length,
    complete: 0,
    inProgress: 0,
    notStarted: 0,
  };
  for (const { status } of entries) {
    if (status === "complete") counts.complete += 1;
    else if (status === "in-progress") counts.inProgress += 1;
    else counts.notStarted += 1;
  }
  return counts;
};

export interface Distribution {
  teamId: string;
  count: number;
  /** 0-100, rounded to a whole number. */
  pct: number;
}

/** How often each team was picked, most picked first. */
export const pickDistribution = (
  teamIds: readonly (string | null | undefined)[]
): Distribution[] => {
  const counts = new Map<string, number>();
  let total = 0;
  for (const id of teamIds) {
    if (!id) continue;
    total += 1;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([teamId, count]) => ({
      teamId,
      count,
      pct: total === 0 ? 0 : Math.round((count / total) * 100),
    }))
    .sort((a, b) => b.count - a.count || a.teamId.localeCompare(b.teamId));
};

/** Winner's team id for a completed game with scores, else null. */
export const gameWinner = (
  game: Pick<
    StatsGame,
    "completed" | "homeScore" | "awayScore" | "homeTeamId" | "awayTeamId"
  >
): string | null => {
  if (!game.completed || game.homeScore === null || game.awayScore === null) {
    return null;
  }
  if (game.homeScore === game.awayScore) return null;
  return game.homeScore > game.awayScore ? game.homeTeamId : game.awayTeamId;
};

/** Winners of decided bracket slots, matched to real playoff games by seed. */
export const bracketSlotWinners = (
  playoffGames: readonly StatsGame[],
  seeds: Seeds
): Partial<Record<BracketSlot, string>> => {
  const winners: Partial<Record<BracketSlot, string>> = {};
  for (const game of playoffGames) {
    const round = playoffRound(game);
    const winner = gameWinner(game);
    if (!round || !winner) continue;
    const slot = slotForMatchup(round, game.homeTeamId, game.awayTeamId, seeds);
    if (slot) winners[slot] = winner;
  }
  return winners;
};

export type PickResult = "correct" | "incorrect" | null;

export const bracketPickResult = (
  slot: BracketSlot,
  teamId: string | null | undefined,
  winners: Partial<Record<BracketSlot, string>>
): PickResult => {
  const winner = winners[slot];
  if (!teamId || !winner) return null;
  return winner === teamId ? "correct" : "incorrect";
};

export const BRACKET_SLOT_ORDER: BracketSlot[] = BRACKET.map((b) => b.slot);

export interface AttentionItem {
  id: string;
  severity: "warning" | "info";
  title: string;
  detail: string;
  href: string;
  action: string;
}

export interface AttentionInput {
  gamesTotal: number;
  gamesMissingPoints: number;
  placeholderGames: number;
  seedCount: number;
  bracketLock: BracketLock;
  /** Entries missing picks that lock in the next 48 hours. */
  entriesMissingSoon: number;
  notStarted: number;
  now: Date;
}

const plural = (n: number, word: string, pluralWord = `${word}s`) =>
  `${n} ${n === 1 ? word : pluralWord}`;

/** Things an admin should fix, most urgent first, each with a direct link. */
export const attentionItems = (input: AttentionInput): AttentionItem[] => {
  const items: AttentionItem[] = [];
  if (input.gamesTotal === 0) {
    items.push({
      id: "no-games",
      severity: "warning",
      title: "No bowl games loaded yet",
      detail:
        "Sync games from CollegeFootballData (Sync games button above) or load the placeholder slate.",
      href: "/admin/games",
      action: "Go to games",
    });
  }
  if (input.entriesMissingSoon > 0) {
    items.push({
      id: "incomplete-soon",
      severity: "warning",
      title: `${plural(
        input.entriesMissingSoon,
        "entry is",
        "entries are"
      )} missing picks that lock within 48 hours`,
      detail: "Copy their emails from the Entries page and send a reminder.",
      href: "/admin/participants?filter=incomplete",
      action: "See incomplete entries",
    });
  }
  if (input.gamesMissingPoints > 0) {
    items.push({
      id: "missing-points",
      severity: "warning",
      title: `${plural(
        input.gamesMissingPoints,
        "game is",
        "games are"
      )} missing point values`,
      detail: "Participants see “? pts” until both teams have a point value.",
      href: "/admin/games",
      action: "Set point values",
    });
  }
  if (input.seedCount < SEEDS_REQUIRED) {
    items.push({
      id: "seeds",
      severity: "warning",
      title:
        input.seedCount === 0
          ? "Playoff seeds aren't set"
          : `Only ${input.seedCount} of ${SEEDS_REQUIRED} playoff seeds are set`,
      detail:
        "Participants can't fill out their bracket until all 12 seeds are entered.",
      href: "/admin/bracket",
      action: "Set seeds",
    });
  }
  if (!input.bracketLock.locksAt) {
    items.push({
      id: "bracket-lock",
      severity: "warning",
      title: "Bracket lock time is unknown",
      detail:
        "No lock time is set and no playoff games are loaded. Set a lock time so brackets close on time.",
      href: "/admin/bracket",
      action: "Set lock time",
    });
  }
  if (input.placeholderGames > 0) {
    items.push({
      id: "placeholders",
      severity: "info",
      title: `${plural(
        input.placeholderGames,
        "placeholder game is",
        "placeholder games are"
      )} still loaded`,
      detail:
        "Once the real games are synced, clear the placeholders (and any picks on them).",
      href: "/admin/games",
      action: "Review games",
    });
  }
  if (input.notStarted > 0) {
    items.push({
      id: "not-started",
      severity: "info",
      title: `${plural(
        input.notStarted,
        "entry hasn't",
        "entries haven't"
      )} made any picks`,
      detail: "Send them their personal invite link.",
      href: "/admin/participants?filter=not-started",
      action: "See who",
    });
  }
  return items;
};

/** Short team name for dense grids, e.g. "Mississippi State" -> "Miss. St". */
export const shortTeamName = (name: string): string => {
  if (name.length <= 11) return name;
  return name
    .replace(/\bUniversity\b/g, "")
    .replace(/\bState\b/g, "St")
    .replace(/\bMississippi\b/g, "Miss.")
    .replace(/\bCarolina\b/g, "Car.")
    .replace(/\bNorthern\b/g, "N.")
    .replace(/\bSouthern\b/g, "So.")
    .replace(/\bWestern\b/g, "W.")
    .replace(/\bEastern\b/g, "E.")
    .replace(/\bCentral\b/g, "C.")
    .replace(/\bNorth\b/g, "N.")
    .replace(/\bSouth\b/g, "S.")
    .replace(/\bInternational\b/g, "Intl")
    .replace(/\s+/g, " ")
    .trim();
};
