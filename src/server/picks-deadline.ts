import { type FootballMatchup, type Season } from "@prisma/client";
import { PICKS_DEADLINE_UTC } from "server/constants/season-config";
import { prisma } from "server/db/client";

export type DeadlineSource = "admin" | "season-config" | "first-kickoff";

export interface PicksDeadline {
  /** When every pick locks and everyone's picks become public. */
  deadline: Date | null;
  source: DeadlineSource | null;
  /** now >= deadline: picks are locked and visible to everyone. */
  locked: boolean;
}

type SeasonLike = Pick<Season, "id" | "year" | "bracketLocksAt">;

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
  const pinned = PICKS_DEADLINE_UTC[season.year];
  if (season.bracketLocksAt) {
    deadline = season.bracketLocksAt;
    source = "admin";
  } else if (pinned) {
    deadline = new Date(pinned);
    source = "season-config";
  } else {
    for (const g of games) {
      if (!deadline || g.startDate < deadline) deadline = g.startDate;
    }
    source = deadline ? "first-kickoff" : null;
  }
  return {
    deadline,
    source,
    locked: deadline !== null && now >= deadline,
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
