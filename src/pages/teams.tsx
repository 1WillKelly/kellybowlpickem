import { type Season } from "@prisma/client";
import BigLogoHeader from "components/BigLogoHeader/BigLogoHeader";
import FullScreenLoading from "components/FullScreenLoading";
import Nav from "components/navigation/Nav";
import StandingsTable from "components/table/StandingsTable";
import { type NextPage } from "next";

import Head from "next/head";
import Link from "next/link";
import { type TeamWithScores } from "types/admin-types";
import styles from "../styles/Home.module.scss";
import { trpc } from "utils/trpc";
import { createSSG } from "server/trpc/ssg";
import HeadMetadata from "components/HeadMetadata";
import PicksHiddenNotice from "components/PicksHiddenNotice";
import { rankTeams, round2 } from "utils/standings";

interface TeamSummaryProps {
  season: Season;
  teams: readonly TeamWithScores[];
  picksHidden?: boolean;
  picksDeadline?: Date | null;
}

const TeamSummary: React.FC<TeamSummaryProps> = (props) => {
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
            items={rankTeams(props.teams)}
            columnNames={() => [
              "Name",
              "Average Score",
              "Possible Score",
              "Members",
            ]}
            renderItem={(team) => [
              <Link key={team.id} href={`/teams/${team.id}`} title={team.name}>
                {team.name}
              </Link>,
              round2(team.average),
              round2(team.possibleAverage),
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
