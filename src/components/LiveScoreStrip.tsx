import React from "react";
import LiveDot from "components/LiveDot";
import { useMountedLate } from "utils/hydrated";
import TeamLogo from "components/TeamLogo";
import { teamAbbr } from "utils/team-abbr";
import { type LogoTeam } from "utils/team-logo";

type StripTeam = LogoTeam & { name: string; abbreviation?: string | null };

export interface StripGame {
  id: string;
  name: string | null;
  homeScore: number | null;
  awayScore: number | null;
  liveDetail: string | null;
  homeTeam: StripTeam;
  awayTeam: StripTeam;
}

const TeamScore: React.FC<{
  team: StripTeam;
  score: number | null;
  leading: boolean;
}> = ({ team, score, leading }) => (
  <span className="inline-flex items-baseline gap-1.5">
    <span className={leading ? "font-semibold text-ink" : "text-muted"}>
      {teamAbbr(team)}
    </span>
    <span
      className={`tabular-nums ${
        leading ? "font-semibold text-ink" : "text-muted"
      }`}
    >
      {score ?? 0}
    </span>
  </span>
);

/** One live game: both logos, abbreviations and scores, and the clock. */
export const LiveScoreChip: React.FC<{ game: StripGame }> = ({ game }) => {
  const home = game.homeScore ?? 0;
  const away = game.awayScore ?? 0;
  // A game that goes live while you're watching pops in gently.
  const late = useMountedLate();
  return (
    <div
      className={`${
        late ? "motion-safe:animate-pop-in " : ""
      }relative flex shrink-0 snap-start items-center gap-3 rounded-2xl border border-line bg-white py-2 pl-2 pr-4 shadow-card`}
      title={game.name ?? undefined}
    >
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
      <span className="flex items-center gap-2 whitespace-nowrap text-sm">
        <TeamScore team={game.awayTeam} score={away} leading={away > home} />
        <span className="text-line">–</span>
        <TeamScore team={game.homeTeam} score={home} leading={home > away} />
      </span>
      <span className="flex items-center gap-1.5 whitespace-nowrap text-sm font-medium text-incorrect">
        <LiveDot className="h-2 w-2" />
        <span className="sr-only">Live, </span>
        {game.liveDetail ?? "Live"}
      </span>
    </div>
  );
};

/**
 * Live games as a row of score chips. Scrolls sideways on phones; wraps on
 * wider screens (600px is the site-wide mobile breakpoint).
 */
const LiveScoreStrip: React.FC<{ games: StripGame[] }> = ({ games }) => (
  <div
    aria-label="Live scores"
    className="flex w-full min-w-0 snap-x scroll-px-3 gap-2 overflow-x-auto px-3 py-1 [scrollbar-width:none] min-[601px]:flex-wrap min-[601px]:overflow-visible min-[601px]:px-0"
  >
    {games.map((g) => (
      <LiveScoreChip key={g.id} game={g} />
    ))}
  </div>
);

export default LiveScoreStrip;
