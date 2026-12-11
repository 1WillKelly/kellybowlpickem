import { type ParticipantSeasonScore, type Season } from "@prisma/client";
import BigLogoHeader from "components/BigLogoHeader/BigLogoHeader";
import FullScreenLoading from "components/FullScreenLoading";
import Nav from "components/navigation/Nav";
import StandingsTable from "components/table/StandingsTable";
import { type NextPage } from "next";

import Head from "next/head";
import { type TeamWithScores } from "types/admin-types";
import styles from "../styles/Home.module.scss";
import { trpc } from "utils/trpc";
import { createSSG } from "server/trpc/ssg";
import HeadMetadata from "components/HeadMetadata";
import PicksHiddenNotice from "components/PicksHiddenNotice";

interface TeamSummaryProps {
  season: Season;
  teams: readonly TeamWithScores[];
  picksHidden?: boolean;
  picksDeadline?: Date | null;
}

interface TeamSummary extends TeamWithScores {
  teamTotal: number;
  teamAverage: number;
  teamPossibleTotal: number;
}

const getScores = (team: TeamWithScores): ParticipantSeasonScore[] => {
  return team.members.flatMap((m) => {
    return m.participant.seasonScores;
  });
};

const roundFloat = (input: number): number => {
  return Math.round(input * 100) / 100;
};

const TeamSummary: React.FC<TeamSummaryProps> = (props) => {
  const teamSummaries: TeamSummary[] = props.teams
    .map((t) => {
      const scores = getScores(t);
      const teamTotal = scores.map((s) => s.points).reduce((a, b) => a + b, 0);
      const teamAverage = teamTotal / t.members.length;
      const teamPossibleTotal = scores
        .map((s) => s.possiblePoints)
        .reduce((a, b) => a + b, 0);

      return {
        ...t,
        teamTotal,
        teamPossibleTotal,
        teamAverage,
      };
    })
    .sort((a, b) => b.teamAverage - a.teamAverage);

  return (
    <>
      <HeadMetadata />
      <main>
        <Nav />
        <BigLogoHeader />
        {props.picksHidden && (
          <PicksHiddenNotice deadline={props.picksDeadline ?? null} />
        )}
        <section className={styles["individual-standings"]}>
          <StandingsTable
            loading={false}
            items={teamSummaries}
            columnNames={() => [
              "Name",
              "Average Score",
              "Possible Score",
              "Members",
            ]}
            renderItem={(team) => [
              team.name,
              roundFloat(team.teamAverage),
              roundFloat(team.teamPossibleTotal / team.members.length),
              team.members.length,
            ]}
          />
        </section>
      </main>
    </>
  );
};

const TeamsPage: NextPage = () => {
  const { data, isLoading } = trpc.teams.teamSummary.useQuery();
  return (
    <>
      <Head>
        <title>Teams - Kelly Bowl Pick&apos;em</title>
      </Head>
      {isLoading ? (
        <FullScreenLoading />
      ) : data?.season && data?.teams ? (
        <TeamSummary
          season={data.season}
          teams={data.teams}
          picksHidden={data.picksHidden}
          picksDeadline={data.picksDeadline}
        />
      ) : (
        <div className="text-center">Unable to load teams</div>
      )}
    </>
  );
};

export const getStaticProps = async () => {
  const ssg = createSSG();
  await ssg.teams.teamSummary.prefetch();
  return { props: { trpcState: ssg.dehydrate() }, revalidate: 60 };
};

export default TeamsPage;
