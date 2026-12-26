import React from "react";
import { playoffRound } from "utils/playoff";
import { kickoffPT, upNextMood } from "utils/schedule";
import { type BoardGame, gameName } from "./types";

/**
 * One line about what's coming when nothing is live: "Tomorrow · Holiday
 * Bowl at 5 PM PT", with an emoji for the occasion and a
 * tag for the title game and playoffs. (The drawer below has the counts.)
 */
const UpNext: React.FC<{ games: BoardGame[]; label: string }> = ({
  games,
  label,
}) => {
  const [first] = games;
  if (!first) return null;
  const mood = upNextMood(
    games.map((g) => ({ startDate: g.startDate, round: playoffRound(g) }))
  );
  return (
    <div className="flex items-center gap-3 px-4 py-3 text-sm">
      <span aria-hidden className="text-lg leading-none">
        {mood.emoji}
      </span>
      <p className="min-w-0 flex-1 text-muted">
        <span className="font-semibold text-ink">{label}</span>
        <span className="text-line"> · </span>
        <span className="text-ink">{gameName(first)}</span> at{" "}
        <span className="whitespace-nowrap">
          {kickoffPT(first.startDate)} PT
        </span>
      </p>
      {mood.tag && (
        <span className="shrink-0 whitespace-nowrap rounded-full bg-brand/10 px-2.5 py-1 text-xs font-semibold text-brand">
          {mood.tag}
        </span>
      )}
    </div>
  );
};

export default UpNext;
