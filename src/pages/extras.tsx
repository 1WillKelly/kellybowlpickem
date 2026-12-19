import { type NextPage } from "next";
import Head from "next/head";
import { useSession } from "next-auth/react";
import React, { useEffect, useState } from "react";
import Nav from "components/navigation/Nav";
import HeadMetadata from "components/HeadMetadata";
import OddsBoard from "components/extras/OddsBoard";
import Replay from "components/extras/Replay";
import { trpc } from "utils/trpc";

// Same key the picks page uses, so "you" is highlighted.
const TOKEN_KEY = "bowlpickem.entryToken";

type Tab = "odds" | "replay";

const Loading: React.FC = () => (
  <div className="mx-3 space-y-2 min-[601px]:mx-0">
    {Array.from({ length: 6 }, (_, i) => (
      <div key={i} className="h-14 animate-pulse rounded-xl bg-line/50" />
    ))}
  </div>
);

const Failed: React.FC<{ message: string }> = ({ message }) => (
  <p className="mx-3 rounded-xl border border-incorrect/30 bg-incorrect/5 p-4 text-sm text-incorrect min-[601px]:mx-0">
    {message}
  </p>
);

const OddsTab: React.FC<{ token?: string }> = ({ token }) => {
  const q = trpc.extras.odds.useQuery(
    { token },
    { refetchInterval: 60_000, keepPreviousData: true }
  );
  if (q.error) return <Failed message={q.error.message} />;
  if (!q.data) return <Loading />;
  return <OddsBoard data={q.data} />;
};

const ReplayTab: React.FC<{ token?: string }> = ({ token }) => {
  const q = trpc.extras.replay.useQuery({ token });
  if (q.error) return <Failed message={q.error.message} />;
  if (!q.data) return <Loading />;
  return <Replay data={q.data} />;
};

const ExtrasPage: NextPage = () => {
  const { data: session, status } = useSession();
  const isAdmin = trpc.admin.isAdmin.useQuery(undefined, {
    retry: false,
    enabled: !!session,
  });
  const [tab, setTab] = useState<Tab>("odds");
  const [token, setToken] = useState<string | undefined>(undefined);
  useEffect(() => {
    setToken(window.localStorage.getItem(TOKEN_KEY) ?? undefined);
    if (window.location.hash === "#replay") setTab("replay");
  }, []);

  const allowed = isAdmin.data?.ok === true;
  const checking = status === "loading" || (!!session && isAdmin.isLoading);

  return (
    <>
      <HeadMetadata />
      <Head>
        <title>Extras - Kelly Bowl Pick&apos;em</title>
      </Head>
      <main>
        <Nav />
        <div className="mx-auto w-full max-w-5xl pb-12 pt-4 min-[601px]:px-8">
          <div className="mb-4 px-3 min-[601px]:px-0">
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">
                Extras
              </h1>
              <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-semibold text-brand">
                Admins only for now
              </span>
            </div>
          </div>
          {checking ? (
            <Loading />
          ) : !allowed ? (
            <p className="mx-3 rounded-xl border border-line bg-white p-6 text-center text-muted min-[601px]:mx-0">
              Fun stuff is coming soon. 🏈
            </p>
          ) : (
            <>
              <div
                role="tablist"
                aria-label="Extras"
                className="mb-4 flex gap-6 border-b border-line px-3 min-[601px]:px-0"
              >
                {(
                  [
                    ["odds", "Win odds"],
                    ["replay", "The Replay"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={tab === key}
                    onClick={() => {
                      setTab(key);
                      window.history.replaceState(
                        null,
                        "",
                        key === "replay" ? "#replay" : "#"
                      );
                    }}
                    className={`-mb-px min-h-[44px] border-b-2 font-medium ${
                      tab === key
                        ? "border-brand text-ink"
                        : "border-transparent text-muted"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {tab === "odds" ? (
                <div className="max-w-3xl">
                  <OddsTab token={token} />
                </div>
              ) : (
                <ReplayTab token={token} />
              )}
            </>
          )}
        </div>
      </main>
    </>
  );
};

export default ExtrasPage;
