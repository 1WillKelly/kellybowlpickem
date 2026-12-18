import { type FootballMatchup, type Season } from "@prisma/client";
import { PICKS_DEADLINE_UTC } from "server/constants/season-config";
import { prisma } from "server/db/client";

export type DeadlineSource = "admin" | "season-config" | "first-kickoff";

export interface PicksDeadline {
  /**
   * When picks close: the base deadline plus any late-entry window. During
   * the late window, games that have kicked off are locked (isGameLocked).
   */
  deadline: Date | null;
  /** The deadline before the late-entry window (usually the first kickoff). */
  baseDeadline: Date | null;
  /** Hours of late entry after baseDeadline (0 = none). */
  lateEntryHours: number;
  source: DeadlineSource | null;
  /** now >= deadline: picks are locked. */
  locked: boolean;
  /**
   * When everyone's picks become public: the deadline or the first kickoff,
   * whichever is first. Pushing the deadline back for a late window doesn't
   * hide picks again once games have started.
   */
  publicAt: Date | null;
  /** now >= publicAt */
  public: boolean;
}

type SeasonLike = Pick<Season, "id" | "year" | "bracketLocksAt"> &
  Partial<Pick<Season, "lateEntryHours">>;

const HOUR = 60 * 60 * 1000;

/**
 * The single picks deadline for a season, in priority order:
 * 1. an admin override (Season.bracketLocksAt)
 * 2. the pinned deadline in season-config
 * 3. the earliest synced game's kickoff
 */
export const resolvePicksDeadline = (
  season: SeasonLike,
  games: readonly Pick<FootballMatchup, "startDate">[],
  now: Date = new Date()
): PicksDeadline => {
  let deadline: Date | null = null;
  let source: DeadlineSource | null = null;
  let firstKickoff: Date | null = null;
  for (const g of games) {
    if (!firstKickoff || g.startDate < firstKickoff) firstKickoff = g.startDate;
  }
  const pinned = PICKS_DEADLINE_UTC[season.year];
  if (season.bracketLocksAt) {
    deadline = season.bracketLocksAt;
    source = "admin";
  } else if (pinned) {
    deadline = new Date(pinned);
    source = "season-config";
  } else {
    deadline = firstKickoff;
    source = deadline ? "first-kickoff" : null;
  }
  const lateEntryHours = Math.max(0, season.lateEntryHours ?? 0);
  const baseDeadline = deadline;
  const closesAt = baseDeadline
    ? new Date(baseDeadline.getTime() + lateEntryHours * HOUR)
    : null;
  const publicAt =
    deadline && firstKickoff
      ? deadline < firstKickoff
        ? deadline
        : firstKickoff
      : deadline ?? null;
  return {
    deadline: closesAt,
    baseDeadline,
    lateEntryHours,
    source,
    locked: closesAt !== null && now >= closesAt,
    publicAt,
    public: publicAt !== null && now >= publicAt,
  };
};

export const getPicksDeadline = async (
  season: SeasonLike,
  now: Date = new Date()
): Promise<PicksDeadline> => {
  const first = await prisma.footballMatchup.findFirst({
    where: { seasonId: season.id },
    orderBy: { startDate: "asc" },
    select: { startDate: true },
  });
  return resolvePicksDeadline(season, first ? [first] : [], now);
};

/**
 * A single game is locked once the deadline passes, or (belt and braces) once
 * it has kicked off, e.g. if an admin set the deadline after an early game.
 */
export const isGameLocked = (
  game: Pick<FootballMatchup, "startDate">,
  deadline: PicksDeadline,
  now: Date = new Date()
): boolean => deadline.locked || now >= game.startDate;
