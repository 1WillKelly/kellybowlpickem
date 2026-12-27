import React from "react";
import { type RouterOutputs } from "utils/trpc";
import { type RankedTeam, round2 } from "utils/standings";

type Player =
  RouterOutputs["participants"]["participantsWithScores"]["participants"][number];

const number = (n: number) => round2(n).toLocaleString("en-US");

/** How far a team is from the one it's chasing (or holding off). */
const gapLine = (team: RankedTeam<unknown>, all: RankedTeam<unknown>[]) => {
  const leading = team.place === 1;
  const other = all[leading ? 1 : 0];
  if (!other) return "per member";
  const gap = Math.abs(team.average - other.average);
  if (gap < 0.005) return leading ? "tied for 1st" : "tied with 1st";
  return `${number(gap)} ${leading ? "ahead of 2nd" : "behind 1st"}`;
};

/** A team's combined numbers, above its players' standings. */
const TeamStats: React.FC<{
  team: RankedTeam<{ members: readonly unknown[] }>;
  teams: RankedTeam<unknown>[];
  players: readonly Player[];
}> = ({ team, teams, players }) => {
  const settled = players.flatMap((p) => p.completedPicks);
  const correct = settled.filter((p) => p.correct).length;
  const live = players.reduce((sum, p) => sum + p.livePoints, 0);
  const stats: { label: string; value: React.ReactNode; note: string }[] = [
    {
      label: "Average score",
      value: number(team.average),
      note: gapLine(team, teams),
    },
    {
      label: "Total points",
      value: (
        <>
          {number(team.total)}
          {live > 0 && (
            <span
              className="ml-1.5 text-sm font-medium text-correct"
              title="Points from games they're winning right now"
            >
              +{number(live)}
            </span>
          )}
        </>
      ),
      note: `${team.members.length} ${
        team.members.length === 1 ? "member" : "members"
      }`,
    },
    {
      label: "Correct picks",
      value: settled.length
        ? `${Math.round((correct / settled.length) * 100)}%`
        : "–",
      note: settled.length
        ? `${number(correct)} of ${number(settled.length)}`
        : "no games final yet",
    },
    {
      label: "Average potential",
      value: number(team.possibleAverage),
      note: "if every pick hits",
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-line bg-line shadow-card min-[601px]:grid-cols-4">
      {stats.map((s) => (
        <div key={s.label} className="flex flex-col bg-white px-4 py-3">
          <dt className="text-xs text-muted">{s.label}</dt>
          <dd className="mt-0.5 text-xl font-semibold tabular-nums text-ink">
            {s.value}
          </dd>
          <dd className="mt-0.5 text-xs text-muted">{s.note}</dd>
        </div>
      ))}
    </dl>
  );
};

export default TeamStats;
