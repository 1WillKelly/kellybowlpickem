import { type GetStaticPaths, type GetStaticProps, type NextPage } from "next";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import { type DehydratedState } from "@tanstack/react-query";

import FullScreenLoading from "components/FullScreenLoading";
import HeadMetadata from "components/HeadMetadata";
import Nav from "components/navigation/Nav";
import Table from "components/table/Table";
import TeamStats from "components/TeamStats";
import { createSSG } from "server/trpc/ssg";
import homeStyles from "styles/Home.module.scss";
import { ordinal, rankTeams } from "utils/standings";
import { trpc } from "utils/trpc";

/** Sorted, so the server and the browser ask for the same list. */
const memberIds = (team: { members: { participant: { id: string } }[] }) =>
  team.members.map((m) => m.participant.id).sort();

/** One team: its totals, and the main standings filtered to its members. */
const TeamPage: NextPage = () => {
  const { query } = useRouter();
  // Keep the totals in step with the table, which refreshes during games.
  const { data, isLoading } = trpc.teams.teamSummary.useQuery(undefined, {
    refetchInterval: 60_000,
  });
  const teams = data ? rankTeams(data.teams) : [];
  const team = teams.find((t) => t.id === query.teamId);
  const participantIds = team ? memberIds(team) : [];
  // The same query as the table below, so it's only fetched once.
  const { data: standings } = trpc.participants.participantsWithScores.useQuery(
    { participantIds },
    { enabled: participantIds.length > 0 }
  );

  if (isLoading || !query.teamId) return <FullScreenLoading />;

  return (
    <>
      <HeadMetadata />
      <Head>
        <title>{`${
          team?.name ?? "Team not found"
        } - Kelly Bowl Pick'em`}</title>
      </Head>
      <main>
        <Nav />
        {!data || !team ? (
          <p className="mt-14 text-center text-muted">
            We can&apos;t find that team.{" "}
            <Link href="/teams" className="font-medium text-primary">
              See all teams
            </Link>
          </p>
        ) : (
          <>
            <header className="mx-4 mb-6 mt-8 text-center min-[601px]:mt-12">
              <h1 className="text-[28px] font-semibold leading-tight text-primary min-[601px]:text-[40px]">
                {team.name}
              </h1>
              {!data.picksHidden && (
                <p className="mt-1 text-[15px] text-muted min-[601px]:text-[17px]">
                  {ordinal(team.place)} of {teams.length} teams
                </p>
              )}
            </header>
            <section className={homeStyles["individual-standings"]}>
              {!data.picksHidden && standings && (
                <div className="mx-auto max-w-[1200px] px-3 pb-4 min-[601px]:px-0">
                  <TeamStats
                    team={team}
                    teams={teams}
                    players={standings.participants}
                  />
                </div>
              )}
              {participantIds.length ? (
                <Table participantIds={participantIds} showOverallRank />
              ) : (
                <p className="text-center text-muted">
                  Nobody is on this team yet.
                </p>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
};

export const getStaticProps = (async ({ params }) => {
  const ssg = createSSG();
  const { teams } = await ssg.teams.teamSummary.fetch();
  const team = teams.find((t) => t.id === params?.teamId);
  if (!team) return { notFound: true, revalidate: 60 };
  await ssg.participants.participantsWithScores.prefetch({
    participantIds: memberIds(team),
  });
  return { props: { trpcState: ssg.dehydrate() }, revalidate: 60 };
}) satisfies GetStaticProps<{ trpcState: DehydratedState }>;

export const getStaticPaths = (async () => {
  // Pre-rendering is only an optimization (fallback renders any page on
  // first visit), so don't fail the build if the database isn't reachable.
  const teams = await createSSG()
    .teams.teamSummary.fetch()
    .then((d) => d.teams)
    .catch((e: unknown) => {
      console.warn("Skipping team page pre-rendering:", e);
      return [];
    });
  return {
    paths: teams.map((t) => ({ params: { teamId: t.id } })),
    fallback: true,
  };
}) satisfies GetStaticPaths;

export default TeamPage;
