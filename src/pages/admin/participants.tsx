import { type NextPage } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useMemo, useState } from "react";
import AdminLayout from "components/layouts/AdminLayout";
import EditParticipantDialog from "components/dialog/EditParticipantDialog";
import DeleteParticipantDialog from "components/dialog/DeleteParticipantDialog";
import {
  Btn,
  BtnLink,
  Card,
  CopyButton,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  ProgressBar,
  StatusBadge,
  TeamChip,
  useNow,
} from "components/admin/ui";
import { CopyInviteButton, EntryMoreMenu } from "components/admin/EntryActions";
import { inviteLink, toCsv } from "utils/csv";
import { formatDateTime, relativeTime } from "utils/relative-time";
import { trpc, type RouterOutputs } from "utils/trpc";

type EntriesData = RouterOutputs["adminDashboard"]["entries"];
type Entry = EntriesData["entries"][number];

const FILTERS = [
  { key: "all", label: "All" },
  { key: "incomplete", label: "Incomplete" },
  { key: "not-started", label: "Not started" },
  { key: "complete", label: "Complete" },
] as const;
type FilterKey = typeof FILTERS[number]["key"];

const matchesFilter = (entry: Entry, filter: FilterKey) => {
  switch (filter) {
    case "all":
      return true;
    case "incomplete":
      return entry.progress.status !== "complete";
    case "not-started":
      return entry.progress.status === "not-started";
    case "complete":
      return entry.progress.status === "complete";
  }
};

type SortKey =
  | "name"
  | "email"
  | "team"
  | "bowl"
  | "bracket"
  | "champion"
  | "activity"
  | "points";

const sortValue = (e: Entry, key: SortKey): string | number => {
  switch (key) {
    case "name":
      return e.name.toLowerCase();
    case "email":
      return e.email.toLowerCase();
    case "team":
      return e.team?.toLowerCase() ?? "￿";
    case "bowl":
      return e.progress.bowlPicked;
    case "bracket":
      return e.progress.bracketPicked;
    case "champion":
      return e.champion?.name.toLowerCase() ?? "￿";
    case "activity":
      return e.lastActivity?.getTime() ?? 0;
    case "points":
      return e.points ?? -1;
  }
};

const SortHeader: React.FC<{
  label: string;
  sortKey: SortKey;
  sort: { key: SortKey; dir: 1 | -1 };
  onSort: (key: SortKey) => void;
  align?: "left" | "right";
  className?: string;
}> = ({ label, sortKey, sort, onSort, align = "left", className }) => {
  const active = sort.key === sortKey;
  return (
    <th
      scope="col"
      aria-sort={
        active ? (sort.dir === 1 ? "ascending" : "descending") : undefined
      }
      className={`whitespace-nowrap px-3 py-2.5 text-xs font-semibold uppercase tracking-wide text-muted ${
        align === "right" ? "text-right" : "text-left"
      } ${className ?? ""}`}
    >
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 uppercase hover:text-ink ${
          active ? "text-ink" : ""
        }`}
      >
        {label}
        <span aria-hidden className={active ? "" : "opacity-30"}>
          {active && sort.dir === -1 ? "↓" : "↑"}
        </span>
      </button>
    </th>
  );
};

const BowlCell: React.FC<{ entry: Entry }> = ({ entry }) => {
  const { bowlPicked, bowlTotal, openGames, openPicked } = entry.progress;
  const missingOpen = openGames - openPicked;
  return (
    <div className="w-24">
      <div className="flex items-baseline justify-between text-sm tabular-nums">
        <span className="font-medium text-ink">
          {bowlPicked}
          <span className="text-muted">/{bowlTotal}</span>
        </span>
      </div>
      <ProgressBar value={bowlPicked} total={bowlTotal} className="mt-1" />
      {missingOpen > 0 && (
        <div className="mt-1 text-xs text-[#9a5b00]">
          {missingOpen} open to pick
        </div>
      )}
    </div>
  );
};

const BracketCell: React.FC<{ entry: Entry; total: number }> = ({
  entry,
  total,
}) => {
  const { bracketPicked, bracketOpen } = entry.progress;
  return (
    <div className="text-sm tabular-nums">
      <span
        className={`font-medium ${
          bracketPicked === total
            ? "text-correct"
            : bracketOpen && bracketPicked < total
            ? "text-[#9a5b00]"
            : "text-ink"
        }`}
      >
        {bracketPicked}
      </span>
      <span className="text-muted">/{total}</span>
    </div>
  );
};

const AdminEntriesPage: NextPage = () => {
  const router = useRouter();
  const now = useNow();
  const { data, error, isLoading, refetch } =
    trpc.adminDashboard.entries.useQuery();

  const queryFilter = router.query.filter;
  const filter: FilterKey = FILTERS.some((f) => f.key === queryFilter)
    ? (queryFilter as FilterKey)
    : "all";
  const setFilter = (key: FilterKey) => {
    const query = { ...router.query };
    if (key === "all") delete query.filter;
    else query.filter = key;
    router.replace({ pathname: router.pathname, query }, undefined, {
      shallow: true,
    });
  };

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({
    key: "name",
    dir: 1,
  });
  const onSort = (key: SortKey) =>
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 1 ? -1 : 1 }
        : // Numbers read best biggest-first
          {
            key,
            dir: ["bowl", "bracket", "activity", "points"].includes(key)
              ? -1
              : 1,
          }
    );

  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Entry>();
  const [deleting, setDeleting] = useState<Entry>();

  const entries = useMemo(() => data?.entries ?? [], [data]);
  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [
          f.key,
          entries.filter((e) => matchesFilter(e, f.key)).length,
        ])
      ) as Record<FilterKey, number>,
    [entries]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries
      .filter((e) => matchesFilter(e, filter))
      .filter(
        (e) =>
          !q ||
          e.name.toLowerCase().includes(q) ||
          e.email.toLowerCase().includes(q) ||
          (e.team ?? "").toLowerCase().includes(q)
      )
      .sort((a, b) => {
        const av = sortValue(a, sort.key);
        const bv = sortValue(b, sort.key);
        if (av < bv) return -sort.dir;
        if (av > bv) return sort.dir;
        return a.name.localeCompare(b.name);
      });
  }, [entries, filter, search, sort]);

  const incomplete = entries.filter((e) => e.progress.status !== "complete");

  let body: React.ReactNode;
  if (isLoading) {
    body = <PageSkeleton />;
  } else if (error || !data) {
    body = <ErrorState message={error?.message} onRetry={() => refetch()} />;
  } else if (entries.length === 0) {
    body = (
      <Card>
        <EmptyState
          icon="🏈"
          title="No entries yet"
          description="People join by entering their email on the picks page. You can also add someone yourself and send them their personal invite link."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Btn variant="primary" onClick={() => setCreating(true)}>
                Add an entry
              </Btn>
              <CopyButton
                label="Copy link to the picks page"
                text={() => `${window.location.origin}/play`}
              />
            </div>
          }
        />
      </Card>
    );
  } else {
    body = (
      <Card bodyClassName="p-0">
        {/* Toolbar */}
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <label className="relative block sm:w-64">
              <span className="sr-only">Search entries</span>
              <span
                aria-hidden
                className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted"
              >
                ⌕
              </span>
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, email or team"
                className="w-full rounded-lg border border-line py-2 pl-8 pr-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </label>
            <div
              role="tablist"
              aria-label="Filter entries"
              className="-mx-1 flex gap-1 overflow-x-auto px-1"
            >
              {FILTERS.map((f) => (
                <button
                  key={f.key}
                  role="tab"
                  type="button"
                  aria-selected={filter === f.key}
                  onClick={() => setFilter(f.key)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                    filter === f.key
                      ? "bg-ink text-white"
                      : "bg-header-bg text-muted ring-1 ring-inset ring-line hover:text-ink"
                  }`}
                >
                  {f.label}
                  <span
                    className={`tabular-nums ${
                      filter === f.key ? "text-white/70" : "text-muted/80"
                    }`}
                  >
                    {counts[f.key]}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <CopyButton
              size="sm"
              disabled={incomplete.length === 0}
              title="Comma-separated, ready to paste into the To: field"
              label={`Copy emails of incomplete entries (${incomplete.length})`}
              text={() => incomplete.map((e) => e.email).join(", ")}
            />
            <CopyButton
              size="sm"
              title="name,email,link for the entries shown below — paste into a spreadsheet or mail merge"
              label={`Copy invite links (CSV)${
                visible.length !== entries.length ? ` · ${visible.length}` : ""
              }`}
              text={() =>
                toCsv([
                  ["name", "email", "invite_link"],
                  ...visible.map((e) => [
                    e.name,
                    e.email,
                    inviteLink(window.location.origin, e.email),
                  ]),
                ])
              }
            />
          </div>
        </div>

        {visible.length === 0 ? (
          filter === "incomplete" && !search ? (
            <EmptyState
              icon="🎉"
              title="Everyone's picks are complete"
              description="Nobody is missing an open pick right now."
            />
          ) : (
            <EmptyState
              title="No entries match"
              description={
                search
                  ? `Nothing matches “${search}”${
                      filter !== "all" ? " with this filter" : ""
                    }.`
                  : "No entries in this group."
              }
              action={
                <Btn
                  onClick={() => {
                    setSearch("");
                    setFilter("all");
                  }}
                >
                  Clear search and filters
                </Btn>
              }
            />
          )
        ) : (
          <>
            {/* Phone: cards */}
            <ul className="divide-y divide-line md:hidden">
              {visible.map((e) => (
                <li key={e.id} className="p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/admin/participants/${e.id}`}
                        className="font-medium text-ink hover:text-primary"
                      >
                        {e.name}
                      </Link>
                      <div className="truncate text-sm text-muted">
                        {e.email}
                      </div>
                    </div>
                    <EntryMoreMenu
                      entry={e}
                      onEdit={() => setEditing(e)}
                      onDelete={() => setDeleting(e)}
                    />
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                    <StatusBadge status={e.progress.status} />
                    <span className="text-muted">
                      Bowls{" "}
                      <span className="font-medium tabular-nums text-ink">
                        {e.progress.bowlPicked}/{e.progress.bowlTotal}
                      </span>
                    </span>
                    <span className="text-muted">
                      Bracket{" "}
                      <span className="font-medium tabular-nums text-ink">
                        {e.progress.bracketPicked}/{data.bracketTotal}
                      </span>
                    </span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-sm">
                    <TeamChip team={e.champion} size={18} empty="No champion" />
                    <span className="shrink-0 text-xs text-muted">
                      {e.lastActivity
                        ? relativeTime(e.lastActivity, now)
                        : "No picks yet"}
                    </span>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <BtnLink
                      href={`/admin/participants/${e.id}`}
                      size="sm"
                      variant="primary"
                      className="flex-1"
                    >
                      View picks
                    </BtnLink>
                    <div className="flex flex-1 [&>button]:w-full">
                      <CopyInviteButton entry={e} />
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            {/* Tablet / desktop: table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full text-sm">
                <thead className="border-b border-line bg-header-bg">
                  <tr>
                    <SortHeader
                      label="Name"
                      sortKey="name"
                      sort={sort}
                      onSort={onSort}
                      className="pl-4 sm:pl-5"
                    />
                    <SortHeader
                      label="Email"
                      sortKey="email"
                      sort={sort}
                      onSort={onSort}
                      className="hidden xl:table-cell"
                    />
                    <SortHeader
                      label="Team"
                      sortKey="team"
                      sort={sort}
                      onSort={onSort}
                      className="hidden lg:table-cell"
                    />
                    <SortHeader
                      label="Bowls"
                      sortKey="bowl"
                      sort={sort}
                      onSort={onSort}
                    />
                    <SortHeader
                      label="Bracket"
                      sortKey="bracket"
                      sort={sort}
                      onSort={onSort}
                    />
                    <SortHeader
                      label="Champion"
                      sortKey="champion"
                      sort={sort}
                      onSort={onSort}
                    />
                    <SortHeader
                      label="Last activity"
                      sortKey="activity"
                      sort={sort}
                      onSort={onSort}
                    />
                    <SortHeader
                      label="Points"
                      sortKey="points"
                      sort={sort}
                      onSort={onSort}
                      align="right"
                    />
                    <th scope="col" className="px-3 py-2.5 pr-4 sm:pr-5">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visible.map((e) => (
                    <tr key={e.id} className="align-middle hover:bg-header-bg">
                      <td className="py-3 pl-4 pr-3 sm:pl-5">
                        <Link
                          href={`/admin/participants/${e.id}`}
                          className="font-medium text-ink hover:text-primary hover:underline"
                        >
                          {e.name}
                        </Link>
                        <div className="mt-1 flex items-center gap-2">
                          <StatusBadge status={e.progress.status} />
                          <span className="max-w-[12rem] truncate text-xs text-muted xl:hidden">
                            {e.email}
                          </span>
                        </div>
                      </td>
                      <td className="hidden max-w-[15rem] truncate px-3 py-3 text-muted xl:table-cell">
                        {e.email}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-3 text-muted lg:table-cell">
                        {e.team ?? <span className="text-muted/50">—</span>}
                      </td>
                      <td className="px-3 py-3">
                        <BowlCell entry={e} />
                      </td>
                      <td className="px-3 py-3">
                        <BracketCell entry={e} total={data.bracketTotal} />
                      </td>
                      <td className="max-w-[11rem] px-3 py-3">
                        <TeamChip team={e.champion} size={22} />
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-muted">
                        {e.lastActivity ? (
                          <time
                            dateTime={e.lastActivity.toISOString()}
                            title={formatDateTime(e.lastActivity)}
                          >
                            {relativeTime(e.lastActivity, now)}
                          </time>
                        ) : (
                          <span className="text-muted/60">No picks yet</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
                        {e.points !== null ? (
                          <>
                            <span className="font-medium text-ink">
                              {e.points}
                            </span>
                            <span className="text-muted">
                              /{e.possiblePoints}
                            </span>
                          </>
                        ) : (
                          <span className="text-muted/60">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap py-3 pl-3 pr-4 text-right sm:pr-5">
                        <div className="flex items-center justify-end gap-1.5">
                          <BtnLink
                            href={`/admin/participants/${e.id}`}
                            size="sm"
                          >
                            View picks
                          </BtnLink>
                          <span className="hidden 2xl:inline-flex">
                            <CopyInviteButton entry={e} />
                          </span>
                          <EntryMoreMenu
                            entry={e}
                            showCopy
                            onEdit={() => setEditing(e)}
                            onDelete={() => setDeleting(e)}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-line px-4 py-2.5 text-xs text-muted sm:px-5">
              Showing {visible.length} of {entries.length} entries
              {data.bracketAvailable
                ? " · Bracket counts 10 slots + champion"
                : " · Bracket opens once all 12 seeds are set"}
            </div>
          </>
        )}
      </Card>
    );
  }

  return (
    <AdminLayout title="Entries">
      <PageHeader
        eyebrow={data ? `${data.season.displayName} season` : undefined}
        title="Entries"
        description="Everyone in the pool and how far along their picks are. Click a name to see all of their picks."
        actions={
          <Btn variant="primary" onClick={() => setCreating(true)}>
            + Add entry
          </Btn>
        }
      />
      {body}
      {creating && (
        <EditParticipantDialog open onClose={() => setCreating(false)} />
      )}
      {editing && (
        <EditParticipantDialog
          key={editing.id}
          open
          participant={editing}
          onClose={() => setEditing(undefined)}
        />
      )}
      {deleting && (
        <DeleteParticipantDialog
          open
          participant={deleting}
          onClose={() => setDeleting(undefined)}
        />
      )}
    </AdminLayout>
  );
};

export default AdminEntriesPage;
