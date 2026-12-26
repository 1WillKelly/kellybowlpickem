import React from "react";
import TeamLogo from "components/TeamLogo";
import { teamAbbr } from "utils/team-abbr";
import { type BoardGame, type BoardTeam } from "./types";

/** Both teams' logos, overlapping. */
export const PairLogos: React.FC<{ game: BoardGame }> = ({ game }) => (
  <span className="flex shrink-0 items-center">
    {[game.awayTeam, game.homeTeam].map((t, i) => (
      <span
        key={i}
        className={`flex h-8 w-8 items-center justify-center rounded-full bg-white ring-1 ring-line ${
          i ? "-ml-2" : ""
        }`}
      >
        <TeamLogo team={t} size={22} />
      </span>
    ))}
  </span>
);

const TeamScore: React.FC<{
  team: BoardTeam;
  score: number | null;
  strong: boolean;
}> = ({ team, score, strong }) => (
  <span
    className={`inline-flex items-baseline gap-1.5 ${
      strong ? "font-semibold text-ink" : "text-muted"
    }`}
  >
    {teamAbbr(team)}
    {score !== null && <span className="tabular-nums">{score}</span>}
  </span>
);

/** "UVA 14 – NU 10" with the leader in bold, or "UVA vs NU" before kickoff. */
export const PairScore: React.FC<{ game: BoardGame; scores: boolean }> = ({
  game,
  scores,
}) => {
  const home = game.homeScore ?? 0;
  const away = game.awayScore ?? 0;
  return (
    <span className="flex items-center gap-2 whitespace-nowrap text-sm max-[359px]:gap-1 max-[359px]:text-xs">
      <TeamScore
        team={game.awayTeam}
        score={scores ? away : null}
        strong={!scores || away > home}
      />
      <span className={scores ? "text-line" : "text-muted"}>
        {scores ? "–" : "vs"}
      </span>
      <TeamScore
        team={game.homeTeam}
        score={scores ? home : null}
        strong={!scores || home > away}
      />
    </span>
  );
};
