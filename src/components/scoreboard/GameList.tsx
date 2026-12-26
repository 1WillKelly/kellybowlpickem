import React from "react";
import LiveDot from "components/LiveDot";
import { gameStatus, kickoffPT } from "utils/schedule";
import { PairLogos, PairScore } from "./TeamPair";
import { type BoardGame, gameName } from "./types";

const Status: React.FC<{ game: BoardGame }> = ({ game }) => {
  switch (gameStatus(game)) {
    case "live":
      return (
        <span className="flex items-center gap-2 font-medium text-incorrect">
          <LiveDot />
          {game.liveDetail ?? "Live"}
        </span>
      );
    case "final":
      return (
        <span className="text-muted">
          {game.liveDetail?.startsWith("Final") ? game.liveDetail : "Final"}
        </span>
      );
    case "off":
      return <span className="text-muted">{game.liveDetail ?? "Off"}</span>;
    default:
      return (
        <span className="font-medium text-ink">
          {kickoffPT(game.startDate)}
        </span>
      );
  }
};

/** A day's games: teams or score, the bowl and channel, and how it stands. */
const GameList: React.FC<{ title?: string; games: BoardGame[] }> = ({
  title,
  games,
}) => (
  <section>
    {title && (
      <h3 className="pt-1 text-xs font-semibold text-muted">{title}</h3>
    )}
    <ul className="min-[601px]:grid min-[601px]:grid-cols-2 min-[601px]:gap-x-10">
      {games.map((g) => {
        const status = gameStatus(g);
        const channel =
          status === "upcoming" || status === "live" ? g.tvChannel : null;
        return (
          <li
            key={g.id}
            className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0 min-[601px]:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
          >
            <PairLogos game={g} />
            <span className="min-w-0 flex-1">
              <PairScore
                game={g}
                scores={status === "final" || status === "live"}
              />
              <span className="mt-0.5 flex text-xs text-muted">
                <span className="truncate">{gameName(g)}</span>
                {channel && (
                  <span className="shrink-0 whitespace-pre"> · {channel}</span>
                )}
              </span>
            </span>
            <span className="shrink-0 whitespace-nowrap text-right text-xs tabular-nums">
              <Status game={g} />
            </span>
          </li>
        );
      })}
    </ul>
  </section>
);

export default GameList;
