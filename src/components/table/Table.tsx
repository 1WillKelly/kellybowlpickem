import TeamLogo from "components/TeamLogo";
import StreakDots from "components/data/StreakDots";
import PickPossiblePoints from "components/PickPossiblePoints";
import Link from "next/link";
import { trpc } from "utils/trpc";
import { useState } from "react";
import LiveBadge from "components/LiveBadge";
import Reveal from "components/motion/Reveal";
import Scoreboard from "components/scoreboard/Scoreboard";
import { SwitchTrack } from "components/scoreboard/HoldSwitch";
import { isLive, livePickStatus } from "utils/live";
import { useRouter } from "next/router";

import StandingsTable from "./StandingsTable";
import PicksHiddenNotice from "components/PicksHiddenNotice";

interface TableProps {
  participantIds?: string[];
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
  // PROTOTYPE: ?hold=header puts "If scores hold" in the Score heading;
  // otherwise it's in the schedule drawer. Drop the one we don't keep.
  const holdInHeader = useRouter().query.hold === "header";
  const scoreboard = (
    <Reveal show={!!schedule && (schedule.today.length > 0 || !!schedule.next)}>
      <div className="mx-auto w-full min-w-0 max-w-[1200px] pb-4">
        {schedule && (
          <Scoreboard
            schedule={schedule}
            hold={
              anyLive && !holdInHeader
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
      <StandingsTable
        individualStandings
        loading={isLoading}
        items={sortedParticipants}
        getKey={(p) => p.id}
        columnNames={() => [
          "Name",
          anyLive && holdInHeader ? (
            <button
              key="score"
              type="button"
              role="switch"
              aria-checked={ifScoresHold}
              title="Rank everyone as if live games ended now"
              onClick={() => setIfScoresHold((v) => !v)}
              className="relative block text-left leading-tight after:absolute after:-inset-2 after:content-['']"
            >
              Score
              <span
                className={`mt-0.5 flex items-center gap-1.5 text-xs font-normal ${
                  ifScoresHold ? "text-primary" : ""
                }`}
              >
                <SwitchTrack on={ifScoresHold} small />
                If scores hold
              </span>
            </button>
          ) : (
            "Score"
          ),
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
