import { type NextPage } from "next";
import Link from "next/link";

import styles from "../styles/Home.module.scss";
import Nav from "components/navigation/Nav";
import Table from "components/table/Table";
import BigLogoHeader from "components/BigLogoHeader/BigLogoHeader";
import { createSSG } from "server/trpc/ssg";
import HeadMetadata from "components/HeadMetadata";
import { trpc } from "utils/trpc";

const Home: NextPage = () => {
  const { data: status } = trpc.entry.status.useQuery();
  return (
    <>
      <HeadMetadata />
      <main>
        <Nav />
        <BigLogoHeader />
        {status?.picksOpen && (
          <div className="mb-6 flex justify-center px-4">
            <Link
              href="/play"
              className="rounded-xl bg-primary px-5 py-3 font-semibold text-white shadow-card"
            >
              🏈 Make your picks
            </Link>
          </div>
        )}
        <section className={styles["individual-standings"]}>
          <Table />
        </section>
      </main>
    </>
  );
};

export const getStaticProps = async () => {
  const ssg = createSSG();
  await ssg.entry.status.prefetch();
  await ssg.participants.participantsWithScores.prefetch({
    participantIds: undefined,
  });
  return { props: { trpcState: ssg.dehydrate() }, revalidate: 60 };
};

export default Home;
