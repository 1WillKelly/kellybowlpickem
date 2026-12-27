import TeamLogo from "components/TeamLogo";
import StreakDots from "components/data/StreakDots";
import PickPossiblePoints from "components/PickPossiblePoints";
import Link from "next/link";
import { trpc } from "utils/trpc";
import { useState } from "react";
import LiveBadge from "components/LiveBadge";
import LiveTag from "components/LiveTag";
import Reveal from "components/motion/Reveal";
import Scoreboard from "components/scoreboard/Scoreboard";
import { HoldNotice } from "components/scoreboard/Hold";
import { isLive, livePickStatus } from "utils/live";
import { compareStandings } from "utils/standings";

import StandingsTable from "./StandingsTable";
import PicksHiddenNotice from "components/PicksHiddenNotice";

interface TableProps {
  participantIds?: string[];
  /** Number the rows by place in the full standings, as if it were filtered. */
  showOverallRank?: boolean;
}

const Table: React.FC<TableProps> = (props) => {
  const { data, isLoading } = trpc.participants.participantsWithScores.useQuery(
    { participantIds: props.participantIds },
    {
      // While a game is on, keep the standings live without a reload, and
      // check back every few minutes when a kickoff is coming up.
      refetchInterval: (d) =>
        d?.schedule.today.some((g) => isLive(g))
          ? 60_000
          : d?.schedule.today.length || d?.schedule.next
          ? 5 * 60_000
          : false,
    }
  );
  const schedule = data?.schedule;
  const anyLive =
    !data?.picksHidden && !!schedule?.today.some((g) => isLive(g));
  const [ifScoresHold, setIfScoresHold] = useState(false);
  const projecting = anyLive && ifScoresHold;
  const scoreboard = (
    <Reveal show={!!schedule && (schedule.today.length > 0 || !!schedule.next)}>
      <div className="mx-auto w-full min-w-0 max-w-[1200px] pb-4">
        {schedule && (
          <Scoreboard
            schedule={schedule}
            hold={
              anyLive
                ? { on: ifScoresHold, onChange: setIfScoresHold }
                : undefined
            }
          />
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
          overallRank: p.overallRank,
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
        overallRank: p.overallRank,
      };
    })
    .sort(compareStandings(projecting));

  if (data?.picksHidden) {
    const total = data.picksTotal ?? 0;
    const roster = [...data.participants].sort((a, b) =>
      a.name.localeCompare(b.name)
    );
    return (
      <>
        {scoreboard}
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
      {scoreboard}
      <Reveal show={projecting}>
        <div className="mx-auto w-full min-w-0 max-w-[1200px] pb-4">
          <HoldNotice onClose={() => setIfScoresHold(false)} />
        </div>
      </Reveal>
      <StandingsTable
        individualStandings
        loading={isLoading}
        items={sortedParticipants}
        getKey={(p) => p.id}
        getRank={
          props.showOverallRank
            ? (p) => p.overallRank?.[projecting ? "projected" : "now"] ?? "–"
            : undefined
        }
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
              {props.showOverallRank && !participant.overallRank ? (
                <span className="text-muted">Didn&apos;t enter</span>
              ) : projecting ? (
                (participant.points ?? 0) + participant.livePoints
              ) : (
                participant.points
              )}
              {anyLive &&
                participant.livePoints > 0 &&
                (projecting ? (
                  <LiveTag
                    className="ml-1.5"
                    title={`Includes ${participant.livePoints} from games they're winning right now`}
                  />
                ) : (
                  <span
                    className="ml-1 text-xs font-medium text-correct"
                    title="Points from games they're winning right now"
                  >
                    +{participant.livePoints}
                  </span>
                ))}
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
