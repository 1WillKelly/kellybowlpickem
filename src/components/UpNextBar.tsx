import React from "react";
import { playoffRound } from "utils/playoff";
import { kickoffPT, upNextMood } from "utils/up-next";

export interface UpNextGame {
  id: string;
  name: string | null;
  startDate: Date;
  isChampionship: boolean;
  homeTeam: { name: string };
  awayTeam: { name: string };
}

const gameName = (g: UpNextGame) =>
  g.name ?? `${g.awayTeam.name} vs ${g.homeTeam.name}`;

/**
 * One line about what's coming when nothing is live: "Tomorrow · Holiday
 * Bowl at 5 PM PT, then 3 more", with an emoji and tag for the occasion
 * (title game, playoffs, holidays, a big slate).
 */
const UpNextBar: React.FC<{
  games: UpNextGame[];
  dayLabel: string | null;
}> = ({ games, dayLabel }) => {
  const [first] = games;
  if (!first) return null;
  const mood = upNextMood(
    games.map((g) => ({ startDate: g.startDate, round: playoffRound(g) }))
  );
  const rest = games.length - 1;
  return (
    <div className="mx-3 flex items-center gap-3 rounded-2xl border border-line bg-white px-4 py-3 text-sm shadow-card min-[601px]:mx-0">
      <span aria-hidden className="text-lg leading-none">
        {mood.emoji}
      </span>
      <p className="min-w-0 flex-1 text-muted">
        <span className="font-semibold text-ink">{dayLabel ?? "Today"}</span>
        <span className="text-line"> · </span>
        <span className="text-ink">{gameName(first)}</span> at{" "}
        <span className="whitespace-nowrap">
          {kickoffPT(first.startDate)} PT
        </span>
        {rest > 0 && `, then ${rest} more`}
      </p>
      <span
        className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
          mood.highlight ? "bg-brand/10 text-brand" : "bg-gray-100 text-ink"
        }`}
      >
        {mood.tag}
      </span>
    </div>
  );
};

export default UpNextBar;
