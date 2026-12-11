import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/router";
import { signOut, useSession } from "next-auth/react";
import React from "react";
import { trpc } from "utils/trpc";
import FootballLogo from "../../../public/images/football-logo.png";

const NavItems = [
  { title: "Overview", url: "/admin", exact: true },
  { title: "Entries", url: "/admin/participants" },
  { title: "Picks grid", url: "/admin/picks-grid" },
  { title: "Games", url: "/admin/games" },
  { title: "Bracket", url: "/admin/bracket" },
  { title: "Teams", url: "/admin/teams" },
  { title: "Groups", url: "/admin/groups" },
  { title: "Import", url: "/admin/picks" },
  { title: "Admins", url: "/admin/admins" },
];

const isActive = (pathname: string, url: string, exact?: boolean) =>
  exact ? pathname === url : pathname === url || pathname.startsWith(`${url}/`);

type SyncMutation = {
  mutate: () => void;
  isLoading: boolean;
  isSuccess: boolean;
  error: { message: string } | null;
};

const SyncRow: React.FC<{
  title: string;
  description: string;
  mutation: SyncMutation;
  /** What happened, in plain words, after a successful run. */
  result?: string;
}> = ({ title, description, mutation, result }) => (
  <div className="flex items-start justify-between gap-3 py-3">
    <div className="min-w-0">
      <div className="text-sm font-medium text-ink">{title}</div>
      <div className="text-xs text-muted">{description}</div>
      {mutation.error ? (
        <div className="mt-1 text-xs text-incorrect">
          {mutation.error.message}
        </div>
      ) : (
        mutation.isSuccess &&
        result && <div className="mt-1 text-xs text-ink">{result}</div>
      )}
    </div>
    <button
      type="button"
      onClick={() => mutation.mutate()}
      disabled={mutation.isLoading}
      className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-60 ${
        mutation.isSuccess
          ? "border-correct/30 bg-correct/10 text-correct"
          : "border-line bg-white text-ink hover:bg-header-bg"
      }`}
    >
      {mutation.isLoading
        ? "Syncing..."
        : mutation.isSuccess
        ? "✓ Synced"
        : "Sync"}
    </button>
  </div>
);

const SyncMenu: React.FC = () => {
  const utils = trpc.useContext();
  const refresh = () => {
    utils.admin.listGames.invalidate();
    utils.adminDashboard.invalidate();
  };
  const syncGames = trpc.admin.syncGames.useMutation({ onSuccess: refresh });
  const syncScores = trpc.admin.syncScores.useMutation({ onSuccess: refresh });
  const syncPlayoff = trpc.adminBracket.syncPlayoffPicks.useMutation({
    onSuccess: () => {
      refresh();
      utils.adminBracket.state.invalidate();
    },
  });
  const anyLoading =
    syncGames.isLoading || syncScores.isLoading || syncPlayoff.isLoading;
  const playoffResult = (() => {
    const r = syncPlayoff.data;
    if (!r) return undefined;
    if ("skipped" in r && r.skipped) {
      return "Nothing to copy yet: brackets are copied once picks lock.";
    }
    const total = r.created + r.championshipCreated;
    return total
      ? `Copied ${total} bracket picks onto playoff games.`
      : "Everything's already copied. New playoff games are picked up as they're added.";
  })();

  return (
    <Popover className="relative">
      <PopoverButton className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium text-ink hover:bg-header-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40">
        <span aria-hidden className={anyLoading ? "animate-spin" : ""}>
          ⟳
        </span>
        <span>{anyLoading ? "Syncing..." : "Sync"}</span>
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: "bottom end", gap: 8 }}
        className="z-50 w-80 divide-y divide-line rounded-xl border border-line bg-white px-4 py-1 shadow-lg"
      >
        <SyncRow
          title="Games"
          description="Pull the bowl schedule and TV info from CollegeFootballData."
          mutation={syncGames}
        />
        <SyncRow
          title="Scores"
          description="Update final scores and settle picks."
          mutation={syncScores}
        />
        <SyncRow
          title="Playoff picks"
          description="After picks lock, copy everyone's bracket onto the real playoff games, including the title game. Also runs with every games sync."
          mutation={syncPlayoff}
          result={playoffResult}
        />
      </PopoverPanel>
    </Popover>
  );
};

const AccountMenu: React.FC = () => {
  const { data: session } = useSession();
  const email = session?.user?.email;
  return (
    <Popover className="relative">
      <PopoverButton
        className="flex items-center gap-2 rounded-full p-0.5 pr-2 text-sm text-muted hover:bg-header-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        title={email ?? undefined}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold uppercase text-primary">
          {(email ?? "?").slice(0, 1)}
        </span>
        <span className="hidden max-w-[14rem] truncate lg:inline">{email}</span>
        <span aria-hidden className="text-xs">
          ▾
        </span>
      </PopoverButton>
      <PopoverPanel
        anchor={{ to: "bottom end", gap: 8 }}
        className="z-50 w-64 rounded-xl border border-line bg-white p-3 shadow-lg"
      >
        <div className="text-xs text-muted">Signed in as</div>
        <div className="truncate text-sm font-medium text-ink">{email}</div>
        <div className="mt-3 flex flex-col gap-1 border-t border-line pt-3">
          <Link
            href="/"
            className="rounded-lg px-2 py-1.5 text-sm text-ink hover:bg-header-bg"
          >
            View public standings
          </Link>
          <button
            type="button"
            onClick={() => signOut()}
            className="rounded-lg px-2 py-1.5 text-left text-sm text-incorrect hover:bg-incorrect/5"
          >
            Sign out
          </button>
        </div>
      </PopoverPanel>
    </Popover>
  );
};

const AdminNav: React.FC = () => {
  const { pathname } = useRouter();

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/admin" className="flex items-center gap-2.5">
          <Image src={FootballLogo.src} alt="" width={36} height={23} />
          <span className="text-sm font-semibold text-ink">
            Bowl Pick&apos;em{" "}
            <span className="font-medium text-muted">Admin</span>
          </span>
        </Link>
        <div className="flex items-center gap-2">
          <SyncMenu />
          <AccountMenu />
        </div>
      </div>
      <nav
        aria-label="Admin sections"
        className="mx-auto max-w-7xl overflow-x-auto px-2 [scrollbar-width:none] sm:px-4"
      >
        <ul className="flex min-w-max gap-1">
          {NavItems.map(({ title, url, exact }) => {
            const active = isActive(pathname, url, exact);
            return (
              <li key={url}>
                <Link
                  href={url}
                  aria-current={active ? "page" : undefined}
                  className={`inline-flex border-b-2 px-3 py-2.5 text-sm transition-colors ${
                    active
                      ? "border-primary font-semibold text-primary"
                      : "border-transparent text-muted hover:border-line hover:text-ink"
                  }`}
                >
                  {title}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </header>
  );
};

export default AdminNav;
