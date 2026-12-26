import React from "react";
import LiveDot from "components/LiveDot";
import { useMountedLate } from "utils/hydrated";
import { PairLogos, PairScore } from "./TeamPair";
import { type BoardGame, gameName } from "./types";

const LiveRow: React.FC<{ game: BoardGame }> = ({ game }) => {
  // A game that goes live while you're watching pops in gently.
  const late = useMountedLate();
  return (
    <li
      className={`${
        late ? "motion-safe:animate-pop-in " : ""
      }relative flex items-center gap-3 border-t border-line px-3 py-2.5 first:border-t-0 max-[359px]:gap-2 min-[601px]:px-4`}
      title={gameName(game)}
    >
      <PairLogos game={game} />
      <PairScore game={game} scores />
      <span className="hidden min-w-0 truncate text-sm text-muted min-[601px]:block">
        {gameName(game)}
      </span>
      <span className="ml-auto flex shrink-0 items-center gap-2 whitespace-nowrap pr-1 text-sm font-medium tabular-nums text-incorrect max-[359px]:gap-1 max-[359px]:pr-0 max-[359px]:text-xs">
        <LiveDot className="h-2 w-2" />
        <span className="sr-only">Live, </span>
        {game.liveDetail ?? "Live"}
      </span>
    </li>
  );
};

/** Games in progress, one full-width line each. */
const LiveScores: React.FC<{ games: BoardGame[] }> = ({ games }) => (
  <ul aria-label="Live scores">
    {games.map((g) => (
      <LiveRow key={g.id} game={g} />
    ))}
  </ul>
);

export default LiveScores;
