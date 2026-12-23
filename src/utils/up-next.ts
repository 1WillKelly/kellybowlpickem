/**
 * Which games to call out when nothing (or not everything) is live: the rest
 * of today's games, or every game on the next day that has games. Days are
 * Pacific time, like the picks deadline, so the server-rendered page and the
 * browser always agree.
 */
export const PT = "America/Los_Angeles";

export const ptDay = (d: Date) =>
  d.toLocaleDateString("en-CA", { timeZone: PT });

interface Upcoming {
  startDate: Date;
}

export const pickUpNext = <G extends Upcoming>(
  upcoming: G[],
  anyLive: boolean,
  now: Date = new Date()
): { games: G[]; dayLabel: string | null } => {
  const sorted = [...upcoming].sort(
    (a, b) => a.startDate.getTime() - b.startDate.getTime()
  );
  const today = ptDay(now);
  const todays = sorted.filter((g) => ptDay(g.startDate) === today);
  // During live games: only what's still to come today.
  if (anyLive || todays.length) return { games: todays, dayLabel: null };
  const first = sorted[0];
  if (!first) return { games: [], dayLabel: null };
  const day = ptDay(first.startDate);
  const tomorrow = ptDay(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  return {
    games: sorted.filter((g) => ptDay(g.startDate) === day),
    dayLabel:
      day === tomorrow
        ? "Tomorrow"
        : first.startDate.toLocaleDateString("en-US", {
            timeZone: PT,
            weekday: "short",
            month: "short",
            day: "numeric",
          }),
  };
};

export interface Mood {
  emoji: string;
  tag: string;
  /** The tag stands out (gold) for the big moments. */
  highlight: boolean;
}

const gameCount = (n: number) => `${n} ${n === 1 ? "game" : "games"}`;

/**
 * An emoji and tag for what's coming, most special first: the title game,
 * the playoffs, the holidays, a big slate, or a regular day.
 */
export const upNextMood = (
  games: { startDate: Date; round: string | null }[]
): Mood => {
  const count = gameCount(games.length);
  if (games.some((g) => g.round === "championship")) {
    return { emoji: "🏆", tag: "Title game", highlight: true };
  }
  if (games.some((g) => g.round !== null)) {
    return { emoji: "🏟️", tag: "Playoffs", highlight: true };
  }
  const first = games[0];
  const md = first ? ptDay(first.startDate).slice(5) : "";
  if (md === "12-31" || md === "01-01") {
    return { emoji: "🎆", tag: count, highlight: false };
  }
  if (md === "12-24" || md === "12-25") {
    return { emoji: "🎄", tag: count, highlight: false };
  }
  if (games.length >= 5) {
    return { emoji: "📺", tag: `Big slate · ${count}`, highlight: false };
  }
  return { emoji: "🏈", tag: count, highlight: false };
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
