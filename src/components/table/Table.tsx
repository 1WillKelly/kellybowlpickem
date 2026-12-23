import TeamLogo from "components/TeamLogo";
import StreakDots from "components/data/StreakDots";
import PickPossiblePoints from "components/PickPossiblePoints";
import Link from "next/link";
import { trpc } from "utils/trpc";
import { useState } from "react";
import LiveBadge from "components/LiveBadge";
import LiveScoreStrip from "components/LiveScoreStrip";
import Reveal from "components/motion/Reveal";
import UpNextBar from "components/UpNextBar";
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
      // and check back every few minutes when a kickoff is coming up.
      refetchInterval: (d) =>
        d?.upcomingGames.some((g) => isLive(g))
          ? 60_000
          : d?.upNext.games.length
          ? 5 * 60_000
          : false,
    }
  );
  const liveGames = data?.upcomingGames.filter((g) => isLive(g)) ?? [];
  const anyLive = !data?.picksHidden && liveGames.length > 0;
  const [ifScoresHold, setIfScoresHold] = useState(false);
  const projecting = anyLive && ifScoresHold;
  const upNext = data?.upNext;
  const showUpNext = !anyLive && !!upNext?.games.length;
  const upNextBar = (
    <Reveal show={showUpNext}>
      <div className="mx-auto w-full min-w-0 max-w-[1200px] pb-4">
        {upNext && (
          <UpNextBar games={upNext.games} dayLabel={upNext.dayLabel} />
        )}
      </div>
    </Reveal>
  );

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
        {upNextBar}
        <PicksHiddenNotice deadline={data.picksDeadline} />
        <StandingsTable
          individualStandings
          showRank={false}
          loading={isLoading}
          skeletonColumns={1}
          items={roster}
          getKey={(p) => p.id}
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
      {upNextBar}
      <Reveal show={anyLive}>
        <div className="mx-auto w-full min-w-0 max-w-[1200px] space-y-3 pb-4">
          <LiveScoreStrip games={liveGames} />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 text-sm min-[601px]:px-0">
            <button
              type="button"
              role="switch"
              aria-checked={ifScoresHold}
              onClick={() => setIfScoresHold((v) => !v)}
              className="inline-flex min-h-[36px] items-center gap-2 rounded-full border border-line bg-white py-1 pl-1 pr-3 font-medium text-ink"
            >
              <span
                aria-hidden
                className={`relative h-5 w-9 rounded-full transition-colors ${
                  ifScoresHold ? "bg-primary" : "bg-line"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${
                    ifScoresHold ? "left-[18px]" : "left-0.5"
                  }`}
                />
              </span>
              If scores hold
            </button>
            <span className="text-xs text-muted">
              {ifScoresHold
                ? "Ranked as if every live game ended now."
                : "Green picks are winning right now."}
            </span>
          </div>
        </div>
      </Reveal>
      <StandingsTable
        individualStandings
        loading={isLoading}
        items={sortedParticipants}
        getKey={(p) => p.id}
        columnNames={() => [
          "Name",
          "Score",
          "Potential",
          ...(data?.upcomingGames.map((g) =>
            isLive(g) ? (
              <div key={g.id} className="leading-tight">
                <div>{g.name}</div>
                <div className="mt-0.5 text-xs font-normal">
                  <LiveBadge detail={g.liveDetail} />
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
