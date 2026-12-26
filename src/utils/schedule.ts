import { isLive } from "utils/live";

/**
 * The day's games for the scoreboard. Days are Pacific time, like the picks
 * deadline, so the server-rendered page and the browser always agree.
 */
export const PT = "America/Los_Angeles";

export const ptDay = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: PT });

export interface ScheduleGame {
  startDate: Date;
  completed: boolean;
  liveState: string | null;
  homeScore: number | null;
  awayScore: number | null;
}

/** "off" is a game ESPN closed without a result: canceled or postponed. */
export type GameStatus = "final" | "live" | "upcoming" | "off";

export const gameStatus = (g: ScheduleGame): GameStatus =>
  g.completed
    ? "final"
    : isLive(g)
    ? "live"
    : g.liveState === "post"
    ? "off"
    : "upcoming";

export interface Schedule<G> {
  /** Every game today, whatever its status, in kickoff order. */
  today: G[];
  /** The next day after today with games still to play. */
  next: { label: string; games: G[] } | null;
}

const HOUR = 60 * 60 * 1000;

export const buildSchedule = <G extends ScheduleGame>(
  games: G[],
  now: Date = new Date()
): Schedule<G> => {
  const sorted = [...games].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime()
  );
  // A late game still going after midnight keeps "today" on its own day.
  const live = sorted.find(
    (g) =>
      gameStatus(g) === "live" &&
      now.getTime() - g.startDate.getTime() < 8 * HOUR
  );
  const today = ptDay(live && live.startDate < now ? live.startDate : now);
  const first = sorted.find(
    (g) => ptDay(g.startDate) > today && gameStatus(g) === "upcoming"
  );
  const nextDay = first && ptDay(first.startDate);
  return {
    today: sorted.filter((g) => ptDay(g.startDate) === today),
    next:
      first && nextDay
        ? {
            label:
              nextDay === ptDay(now)
                ? "Today"
                : nextDay === ptDay(new Date(now.getTime() + 24 * HOUR))
                ? "Tomorrow"
                : first.startDate.toLocaleDateString("en-US", {
                    timeZone: PT,
                    weekday: "short",
                    month: "short",
                    day: "numeric",
                  }),
            games: sorted.filter((g) => ptDay(g.startDate) === nextDay),
          }
        : null,
  };
};

export interface Mood {
  emoji: string;
  /** Only the big moments get a tag. */
  tag: string | null;
}

export const gameCount = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;

/** How the day is going, in one line, for the schedule drawer. */
export const daySummary = <G extends ScheduleGame>({
  today,
  next,
}: Schedule<G>): string => {
  const count = (s: GameStatus) =>
    today.filter((g) => gameStatus(g) === s).length;
  const final = count("final");
  const live = count("live");
  const upcoming = count("upcoming");
  const total = final + live + upcoming;
  const nextLine = next && `${next.label}: ${gameCount(next.games.length)}`;
  if (!total) return next ? `See all ${gameCount(next.games.length)}` : "";
  if (final === total) {
    const done =
      total === 1 ? "Today's game is final" : `All ${total} games final today`;
    return nextLine ? `${done} · ${nextLine}` : done;
  }
  const parts = [
    final && `${final} final`,
    live && `${live} live`,
    upcoming && `${upcoming} upcoming`,
  ].filter(Boolean);
  // All in the same state: the count alone says it.
  return [`${gameCount(total)} today`, ...(parts.length > 1 ? parts : [])].join(
    " · "
  );
};

/**
 * An emoji (and maybe a tag) for what's coming, most special first: the
 * title game, the playoffs, the holidays, a big slate, or a regular day.
 */
export const upNextMood = (
  games: { startDate: Date; round: string | null }[]
): Mood => {
  if (games.some((g) => g.round === "championship")) {
    return { emoji: "🏆", tag: "Title game" };
  }
  if (games.some((g) => g.round !== null)) {
    return { emoji: "🏟️", tag: "Playoffs" };
  }
  const first = games[0];
  const md = first ? ptDay(first.startDate).slice(5) : "";
  if (md === "12-31" || md === "01-01") return { emoji: "🎆", tag: null };
  if (md === "12-24" || md === "12-25") return { emoji: "🎄", tag: null };
  return { emoji: games.length >= 5 ? "📺" : "🏈", tag: null };
};

/** "4:30 PM" (or "9 AM") Pacific. */
export const kickoffPT = (d: Date) =>
  d
    .toLocaleTimeString("en-US", {
      timeZone: PT,
      hour: "numeric",
      minute: "2-digit",
    })
    .replace(":00 ", " ");
