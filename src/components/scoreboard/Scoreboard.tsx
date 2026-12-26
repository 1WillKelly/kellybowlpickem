import React, { useId, useState } from "react";
import Reveal from "components/motion/Reveal";
import { gameCount, gameStatus, type Schedule } from "utils/schedule";
import GameList from "./GameList";
import { HoldRow } from "./HoldSwitch";
import LiveScores from "./LiveScores";
import { type BoardGame } from "./types";
import UpNext from "./UpNext";

interface ScoreboardProps {
  schedule: Schedule<BoardGame>;
  /** "If scores hold", when the drawer is where it's switched on. */
  hold?: { on: boolean; onChange: (on: boolean) => void };
}

/** The drawer's one line: how the day is going. */
export const daySummary = ({ today, next }: Schedule<BoardGame>): string => {
  const count = (s: string) => today.filter((g) => gameStatus(g) === s).length;
  const final = count("final");
  const live = count("live");
  const left = count("upcoming");
  const total = final + live + left;
  const nextLine = next && `${next.label}: ${gameCount(next.games.length)}`;
  if (!total) return next ? `See all ${gameCount(next.games.length)}` : "";
  if (!live && !left) {
    const done =
      total === 1 ? "Today's game is final" : `All ${total} games final today`;
    return nextLine ? `${done} · ${nextLine}` : done;
  }
  return [
    `${gameCount(total)} today`,
    final && `${final} final`,
    left && `${left} left`,
  ]
    .filter(Boolean)
    .join(" · ");
};

/**
 * What's on: live scores (or what's next) on a white card, with a gray
 * drawer attached underneath. The drawer always shows the day's count and
 * slides open to every game.
 */
const Scoreboard: React.FC<ScoreboardProps> = ({ schedule, hold }) => {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const { today, next } = schedule;
  const live = today.filter((g) => gameStatus(g) === "live");
  const left = today.filter((g) => gameStatus(g) === "upcoming");
  const dayOver = !live.length && !left.length;
  const summary = daySummary(schedule);
  const showPill = !!hold?.on && !open;

  return (
    <div className="mx-3 rounded-2xl bg-gray-100 min-[601px]:mx-0">
      <div className="overflow-hidden rounded-2xl border border-line bg-white shadow-card">
        {live.length ? (
          <LiveScores games={live} />
        ) : left.length ? (
          <UpNext games={left} label="Today" />
        ) : next ? (
          <UpNext games={next.games} label={next.label} />
        ) : (
          <p className="px-4 py-3 text-sm text-ink">
            🏁 That&apos;s a wrap on the season
          </p>
        )}
      </div>
      <div className="relative">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((v) => !v)}
          className="flex min-h-[44px] w-full items-center gap-2 rounded-b-2xl px-4 text-left text-[13px] text-muted"
        >
          <span
            className={`min-w-0 flex-1 truncate tabular-nums ${
              showPill ? "pr-24" : ""
            }`}
          >
            {summary}
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className={`h-4 w-4 shrink-0 transition-transform duration-300 ${
              open ? "rotate-180" : ""
            }`}
          >
            <path
              d="M5 8l5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {showPill && (
          // On means the standings aren't the real ones: say so with the
          // drawer shut (open, the switch shows it), and let one tap undo it.
          <button
            type="button"
            onClick={() => hold?.onChange(false)}
            className="absolute right-10 top-1/2 -translate-y-1/2 rounded-full bg-primary px-2.5 py-1 text-xs font-medium text-white after:absolute after:-inset-2 after:content-['']"
          >
            Projected <span aria-hidden>✕</span>
            <span className="sr-only">, show the real standings</span>
          </button>
        )}
      </div>
      <div id={panelId}>
        <Reveal show={open}>
          <div className="space-y-3 px-4 pb-3">
            {hold && <HoldRow {...hold} />}
            {dayOver && next && (
              <GameList
                title={today.length ? next.label : undefined}
                games={next.games}
              />
            )}
            {today.length > 0 && (
              <GameList title={dayOver ? "Today" : undefined} games={today} />
            )}
            <p className="text-xs text-muted">Kickoff times are Pacific.</p>
          </div>
        </Reveal>
      </div>
    </div>
  );
};

export default Scoreboard;
