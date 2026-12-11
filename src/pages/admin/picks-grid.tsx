import { type NextPage } from "next";
import Link from "next/link";
import React, { useMemo, useState } from "react";
import AdminLayout from "components/layouts/AdminLayout";
import TeamLogo from "components/TeamLogo";
import {
  Btn,
  BtnLink,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
} from "components/admin/ui";
import { shortTeamName } from "utils/team-name";
import { downloadCsv, toCsv } from "utils/csv";
import { trpc, type RouterOutputs } from "utils/trpc";

type Grid = RouterOutputs["adminDashboard"]["picksGrid"];
type Column = Grid["columns"][number];

const GROUPS = [
  { key: "all", label: "Everything" },
  { key: "bowl", label: "Bowl games" },
  { key: "bracket", label: "Bracket + champion" },
] as const;
type GroupKey = typeof GROUPS[number]["key"];

const groupAccent: Record<Column["group"], string> = {
  bowl: "border-t-primary/60",
  bracket: "border-t-brand",
  champion: "border-t-brand",
};

const shortDate = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric" });

const PicksGridPage: NextPage = () => {
  const { data, error, isLoading, refetch } =
    trpc.adminDashboard.picksGrid.useQuery();
  const [group, setGroup] = useState<GroupKey>("all");
  const [search, setSearch] = useState("");

  const columns = useMemo(
    () =>
      (data?.columns ?? []).filter((c) =>
        group === "all"
          ? true
          : group === "bowl"
          ? c.group === "bowl"
          : c.group !== "bowl"
      ),
    [data, group]
  );
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.rows ?? []).filter(
      (r) =>
        !q ||
        r.name.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q)
    );
  }, [data, search]);

  const exportCsv = () => {
    if (!data) return;
    const all = data.columns;
    const header = [
      "name",
      "email",
      ...all.map((c) =>
        c.group === "bowl"
          ? c.label
          : c.group === "champion"
          ? "Champion"
          : `Bracket: ${c.label}`
      ),
    ];
    const lines = data.rows.map((r) => [
      r.name,
      r.email,
      ...all.map((c) => {
        const cell = r.cells[c.key];
        return cell ? data.teams[cell.teamId]?.name ?? "" : "";
      }),
    ]);
    downloadCsv(
      `picks-${data.season.displayName}.csv`,
      toCsv([header, ...lines])
    );
  };

  let body: React.ReactNode;
  if (isLoading) {
    body = <PageSkeleton />;
  } else if (error || !data) {
    body = <ErrorState message={error?.message} onRetry={() => refetch()} />;
  } else if (data.rows.length === 0) {
    body = (
      <Card>
        <EmptyState
          title="No entries yet"
          description="The grid fills in as people make their picks."
          action={
            <BtnLink href="/admin/participants" variant="primary">
              Go to entries
            </BtnLink>
          }
        />
      </Card>
    );
  } else {
    body = (
      <Card bodyClassName="p-0">
        <div className="flex flex-col gap-3 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between sm:p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a person"
              aria-label="Find a person"
              className="w-full rounded-lg border border-line px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 sm:w-56"
            />
            <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
              {GROUPS.map((g) => (
                <button
                  key={g.key}
                  type="button"
                  aria-pressed={group === g.key}
                  onClick={() => setGroup(g.key)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium transition-colors ${
                    group === g.key
                      ? "bg-ink text-white"
                      : "bg-header-bg text-muted ring-1 ring-inset ring-line hover:text-ink"
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="hidden items-center gap-1.5 lg:flex">
              <span className="bg-correct/15 h-3 w-3 rounded-sm ring-1 ring-correct/30" />
              Correct
              <span className="ml-2 h-3 w-3 rounded-sm bg-incorrect/10 ring-1 ring-incorrect/30" />
              Incorrect
            </span>
          </div>
        </div>

        {columns.length === 0 ? (
          <EmptyState
            title="No games loaded"
            description="Sync games from the Sync menu to fill in the columns."
            action={<BtnLink href="/admin/games">Go to games</BtnLink>}
          />
        ) : (
          <div
            className="relative max-h-[calc(100vh-16rem)] min-h-[16rem] overflow-auto overscroll-x-contain"
            tabIndex={0}
            aria-label="Picks grid, scrolls horizontally"
          >
            <table className="border-separate border-spacing-0 text-xs">
              <thead>
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 top-0 z-30 h-16 w-36 min-w-[9rem] border-b border-r border-line bg-header-bg px-3 text-left align-bottom text-xs font-semibold uppercase tracking-wide text-muted sm:w-48 sm:min-w-[12rem]"
                  >
                    <span className="block pb-2">
                      {rows.length} {rows.length === 1 ? "entry" : "entries"}
                    </span>
                  </th>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      title={c.label}
                      className={`sticky top-0 z-20 h-16 w-28 min-w-[7rem] max-w-[7rem] border-b border-r border-t-2 border-line bg-header-bg px-2 text-left align-bottom font-medium ${
                        groupAccent[c.group]
                      }`}
                    >
                      <span className="line-clamp-2 pb-0.5 leading-tight text-ink">
                        {c.label}
                      </span>
                      <span className="block pb-1.5 text-[11px] font-normal text-muted">
                        {c.startDate
                          ? shortDate(c.startDate)
                          : c.group === "champion"
                          ? "45 pts"
                          : "Bracket"}
                      </span>
                    </th>
                  ))}
                </tr>
                <tr>
                  <th
                    scope="row"
                    className="sticky left-0 top-16 z-30 h-11 border-b-2 border-r border-line bg-white px-3 text-left text-[11px] font-semibold uppercase tracking-wide text-muted"
                  >
                    Most picked
                  </th>
                  {columns.map((c) => {
                    const leader = data.leaders[c.key];
                    const team = leader ? data.teams[leader.teamId] : null;
                    return (
                      <td
                        key={c.key}
                        className="sticky top-16 z-20 h-11 border-b-2 border-r border-line bg-white px-2"
                      >
                        {leader && team ? (
                          <span
                            className="flex items-center gap-1.5"
                            title={`${team.name}: ${leader.pct}% of ${leader.picks} picks`}
                          >
                            <TeamLogo team={team} size={16} />
                            <span className="font-semibold tabular-nums text-ink">
                              {leader.pct}%
                            </span>
                          </span>
                        ) : (
                          <span className="text-muted/60">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 && (
                  <tr>
                    <td
                      colSpan={columns.length + 1}
                      className="sticky left-0 p-6 text-sm text-muted"
                    >
                      Nobody matches “{search}”.
                    </td>
                  </tr>
                )}
                {rows.map((r) => (
                  <tr key={r.id} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 h-10 border-b border-r border-line bg-white px-3 text-left text-sm font-medium group-hover:bg-header-bg"
                    >
                      <Link
                        href={`/admin/participants/${r.id}`}
                        className="block max-w-[8rem] truncate text-ink hover:text-primary hover:underline sm:max-w-[11rem]"
                        title={`${r.name} · ${r.email}`}
                      >
                        {r.name}
                      </Link>
                    </th>
                    {columns.map((c) => {
                      const cell = r.cells[c.key];
                      const team = cell ? data.teams[cell.teamId] : null;
                      return (
                        <td
                          key={c.key}
                          title={
                            team
                              ? `${r.name}: ${team.name}${
                                  cell?.result ? ` (${cell.result})` : ""
                                }`
                              : `${r.name}: no pick`
                          }
                          className={`h-10 border-b border-r border-line px-2 ${
                            cell?.result === "correct"
                              ? "bg-correct/10"
                              : cell?.result === "incorrect"
                              ? "bg-incorrect/[0.07] text-muted"
                              : "bg-white group-hover:bg-header-bg"
                          }`}
                        >
                          {team ? (
                            <span className="flex items-center gap-1.5">
                              <TeamLogo team={team} size={18} />
                              <span className="truncate">
                                {shortTeamName(team.name)}
                              </span>
                            </span>
                          ) : (
                            <span className="text-muted/40">—</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    );
  }

  return (
    <AdminLayout title="Picks grid" fullWidth>
      <PageHeader
        eyebrow={data ? `${data.season.displayName} season` : undefined}
        title="Picks grid"
        description="Everyone's picks side by side. Scroll sideways for more games; names and headers stay put. Click a name for their full entry."
        actions={
          <Btn variant="primary" onClick={exportCsv} disabled={!data}>
            ↓ Download CSV
          </Btn>
        }
      />
      {body}
    </AdminLayout>
  );
};

export default PicksGridPage;
