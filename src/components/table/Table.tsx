import TeamLogo from "components/TeamLogo";
import StreakDots from "components/data/StreakDots";
import PickPossiblePoints from "components/PickPossiblePoints";
import Link from "next/link";
import { trpc } from "utils/trpc";

import StandingsTable from "./StandingsTable";
import PicksHiddenNotice from "components/PicksHiddenNotice";

interface TableProps {
  participantIds?: string[];
}

const Table: React.FC<TableProps> = (props) => {
  const { data, isLoading } = trpc.participants.participantsWithScores.useQuery(
    { participantIds: props.participantIds }
  );

  const sortedParticipants = data?.participants
    .map((p) => {
      const upcomingPicks = p.upcomingPicks.map((pick) => {
        return (
          <div key={pick.id} className="flex flex-row space-x-2 pr-6">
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
      };
    })
    .sort((a, b) => {
      const overallScore = (b.points ?? 0) - (a.points ?? 0);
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
    <StandingsTable
      individualStandings
      loading={isLoading}
      items={sortedParticipants}
      columnNames={() => [
        "Name",
        "Score",
        "Potential",
        ...(data?.upcomingGames.map((g) => g.name) ?? ["", "", ""]),
      ]}
      renderItem={(participant) => [
        <Link key={participant.id} href={`/user/${participant.id}/picks`}>
          {participant.name}
        </Link>,
        <div
          key={`points-${participant.id}`}
          className="flex items-center justify-between gap-3"
        >
          <div>{participant.points}</div>
          {participant.completedPicks.length > 2 && (
            <StreakDots picks={participant.completedPicks} />
          )}
        </div>,
        participant.possibleTotal,
        ...participant.upcomingPicks,
      ]}
    />
  );
};

export default Table;
