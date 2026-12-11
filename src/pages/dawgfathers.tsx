import { type NextPage } from "next";

import styles from "../styles/Home.module.scss";
import Nav from "components/navigation/Nav";
import Table from "components/table/Table";
import BigLogoHeader from "components/BigLogoHeader/BigLogoHeader";
import HeadMetadata from "components/HeadMetadata";
import Loading from "components/Loading";
import { createSSG } from "server/trpc/ssg";
import { trpc } from "utils/trpc";

// Standings for just the Dawgfathers. Members are managed on Admin → Groups.
const SLUG = "dawgfathers";

const Dawgfathers: NextPage = () => {
  const { data, isLoading } = trpc.groups.bySlug.useQuery(
    { slug: SLUG },
    { retry: false }
  );
  return (
    <>
      <HeadMetadata />
      <main>
        <Nav />
        <BigLogoHeader />
        <section className={styles["individual-standings"]}>
          {isLoading ? (
            <Loading />
          ) : !data || data.participantIds.length === 0 ? (
            <p className="text-center text-muted">
              Nobody is in this group yet.
            </p>
          ) : (
            <Table participantIds={data.participantIds} />
          )}
        </section>
      </main>
    </>
  );
};

export const getStaticProps = async () => {
  const ssg = createSSG();
  // Pre-rendering is an optimization: don't fail the build if the database
  // isn't reachable or migrated yet.
  try {
    const group = await ssg.groups.bySlug.fetch({ slug: SLUG });
    await ssg.participants.participantsWithScores.prefetch({
      participantIds: group.participantIds,
    });
  } catch (e) {
    console.warn("Skipping /dawgfathers pre-rendering:", e);
  }
  return { props: { trpcState: ssg.dehydrate() }, revalidate: 60 };
};

export default Dawgfathers;
