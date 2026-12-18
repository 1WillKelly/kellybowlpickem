import TeamLogo from "components/TeamLogo";
import StreakDots from "components/data/StreakDots";
import PickPossiblePoints from "components/PickPossiblePoints";
import Link from "next/link";
import { trpc } from "utils/trpc";
import { useState } from "react";
import LiveBadge from "components/LiveBadge";
import { isLive, livePickStatus } from "utils/live";

import StandingsTable from "./StandingsTable";
import PicksHiddenNotice from "components/PicksHiddenNotice";

interface TableProps {
  participantIds?: string[];
}

const Table: React.FC<TableProps> = (props) => {
  const { data, isLoading } = trpc.participants.participantsWithScores.useQuery(
    { participantIds: props.participantIds },
    {
      // While a game is on, keep the standings live without a reload.
      refetchInterval: (d) =>
        d?.upcomingGames.some((g) => isLive(g)) ? 60_000 : false,
    }
  );
  const liveGames = data?.upcomingGames.filter((g) => isLive(g)) ?? [];
  const anyLive = !data?.picksHidden && liveGames.length > 0;
  const [ifScoresHold, setIfScoresHold] = useState(false);
  const projecting = anyLive && ifScoresHold;

  const sortedParticipants = data?.participants
    .map((p) => {
      const upcomingPicks = p.upcomingPicks.map((pick) => {
        const status = livePickStatus(pick.teamId, pick.matchup);
        return (
          <div
            key={pick.id}
            className={`flex flex-row space-x-2 pr-6 ${
              status === "winning"
                ? "font-medium text-correct"
                : status === "losing"
                ? "text-incorrect"
                : ""
            }`}
            title={
              status === "winning"
                ? "Winning right now"
                : status === "losing"
                ? "Losing right now"
                : status === "tied"
                ? "Tied right now"
                : undefined
            }
          >
            <TeamLogo team={pick.team} />
            <div>
              {pick.team.name} <PickPossiblePoints pick={pick} />
            </div>
          </div>
        );
      });

      if (p.seasonScores?.length !== 1 || !p.seasonScores[0]) {
        return {
          name: p.name,
          id: p.id,
          upcomingPicks,
          completedPicks: p.completedPicks,
          livePoints: p.livePoints,
        };
      }

      const scoring = p.seasonScores[0];

      return {
        name: p.name,
        id: p.id,
        points: scoring.points,
        possibleTotal: scoring.possiblePoints,
        upcomingPicks,
        completedPicks: p.completedPicks,
        livePoints: p.livePoints,
      };
    })
    .sort((a, b) => {
      const extra = (x: typeof a) => (projecting ? x.livePoints : 0);
      const overallScore =
        (b.points ?? 0) + extra(b) - ((a.points ?? 0) + extra(a));
      if (overallScore !== 0) {
        return overallScore;
      }
      return (b.possibleTotal ?? 0) - (a.possibleTotal ?? 0);
    });

  if (data?.picksHidden) {
    const total = data.picksTotal ?? 0;
    const roster = [...data.participants].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return (
      <>
        <PicksHiddenNotice deadline={data.picksDeadline} />
        <StandingsTable
          individualStandings
          showRank={false}
          loading={isLoading}
          items={roster}
          columnNames={() => ["Name", "Picks in"]}
          renderItem={(participant) => {
            const made = participant.picksMade ?? 0;
            return [
              participant.name,
              <span
                key={`made-${participant.id}`}
                className={made >= total ? "font-medium text-correct" : ""}
              >
                {made >= total ? "✓ All in" : `${made} of ${total}`}
              </span>,
            ];
          }}
        />
      </>
    );
  }

  return (
    <>
      {anyLive && (
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2 px-1 text-sm">
          <LiveBadge
            detail={
              liveGames.length === 1
                ? liveGames[0]?.name ?? null
                : `${liveGames.length} games`
            }
          />
          <button
            type="button"
            role="switch"
            aria-checked={ifScoresHold}
            onClick={() => setIfScoresHold((v) => !v)}
            className={`rounded-full border px-3 py-1 font-medium transition-colors ${
              ifScoresHold
                ? "border-primary bg-primary text-white"
                : "border-line bg-white text-primary"
            }`}
          >
            If scores hold
          </button>
          <span className="text-xs text-muted">
            {ifScoresHold
              ? "Ranked as if every live game ended now."
              : "Green picks are winning right now."}
          </span>
        </div>
      )}
      <StandingsTable
        individualStandings
        loading={isLoading}
        items={sortedParticipants}
        columnNames={() => [
          "Name",
          "Score",
          "Potential",
          ...(data?.upcomingGames.map((g) =>
            isLive(g) ? (
              <div key={g.id} className="leading-tight">
                <div>{g.name}</div>
                <div className="text-xs font-normal">
                  <LiveBadge detail={g.liveDetail} />
                  <div className="text-muted">
                    {g.awayTeam.name} {g.awayScore} · {g.homeTeam.name}{" "}
                    {g.homeScore}
                  </div>
                </div>
              </div>
            ) : (
              g.name
            )
          ) ?? ["", "", ""]),
        ]}
        renderItem={(participant) => [
          <Link
            key={participant.id}
            href={`/user/${participant.id}/picks`}
            title={participant.name}
          >
            {participant.name}
          </Link>,
          <div
            key={`points-${participant.id}`}
            className="flex items-center justify-between gap-3"
          >
            <div>
              {projecting
                ? (participant.points ?? 0) + participant.livePoints
                : participant.points}
              {anyLive && participant.livePoints > 0 && (
                <span
                  className="ml-1 text-xs font-medium text-correct"
                  title="Points from games they're winning right now"
                >
                  {projecting ? "live" : `+${participant.livePoints}`}
                </span>
              )}
            </div>
            {participant.completedPicks.length > 2 && (
              <StreakDots picks={participant.completedPicks} />
            )}
          </div>,
          participant.possibleTotal,
          ...participant.upcomingPicks,
        ]}
      />
    </>
  );
};

export default Table;
