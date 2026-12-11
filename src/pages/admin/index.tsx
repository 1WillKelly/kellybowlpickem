import { type NextPage } from "next";
import Link from "next/link";
import React from "react";
import AdminLayout from "components/layouts/AdminLayout";
import TeamLogo from "components/TeamLogo";
import {
  Badge,
  BtnLink,
  Card,
  CopyButton,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
  ProgressBar,
  Stat,
  useNow,
} from "components/admin/ui";
import { countdown, formatDateTime, relativeTime } from "utils/relative-time";
import { trpc, type RouterOutputs } from "utils/trpc";

type Overview = RouterOutputs["adminDashboard"]["overview"];

const AttentionCard: React.FC<{ items: Overview["attention"] }> = ({
  items,
}) => (
  <Card
    title={
      <span className="flex items-center gap-2">
        Needs attention
        {items.length > 0 && (
          <Badge
            tone={items.some((i) => i.severity === "warning") ? "warn" : "info"}
          >
            {items.length}
          </Badge>
        )}
      </span>
    }
    bodyClassName="p-0"
  >
    {items.length === 0 ? (
      <EmptyState
        compact
        icon="✅"
        title="All clear"
        description="Games have point values, seeds are set and nobody is about to miss a lock."
      />
    ) : (
      <ul className="divide-y divide-line">
        {items.map((item) => (
          <li key={item.id}>
            <Link
              href={item.href}
              className="group flex items-start gap-3 px-4 py-3 hover:bg-header-bg sm:px-5"
            >
              <span
                aria-hidden
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                  item.severity === "warning" ? "bg-brand" : "bg-primary/50"
                }`}
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium text-ink">
                  {item.title}
                </span>
                <span className="block text-sm text-muted">{item.detail}</span>
              </span>
              <span className="hidden shrink-0 self-center whitespace-nowrap text-sm font-medium text-primary group-hover:underline sm:inline">
                {item.action} →
              </span>
              <span
                aria-hidden
                className="self-center text-lg text-muted sm:hidden"
              >
                ›
              </span>
            </Link>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

const NextKickoffCard: React.FC<{
  game: Overview["nextGame"];
  now: Date;
}> = ({ game, now }) => (
  <Card title="Next kickoff">
    {game ? (
      <div>
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-semibold tabular-nums text-ink">
            {countdown(game.startDate, now)}
          </span>
          <span className="text-xs text-muted">
            {formatDateTime(game.startDate)}
          </span>
        </div>
        <div className="mt-3 text-sm font-medium text-ink">
          {game.name ?? "Bowl game"}
        </div>
        <div className="mt-2 flex flex-col gap-1.5 text-sm">
          {[game.awayTeam, game.homeTeam].map((team) => (
            <span key={team.id} className="flex items-center gap-2">
              <TeamLogo team={team} size={22} />
              {team.name}
            </span>
          ))}
        </div>
        {game.tvChannel && (
          <div className="mt-2 text-xs text-muted">on {game.tvChannel}</div>
        )}
      </div>
    ) : (
      <EmptyState
        compact
        title="No upcoming games"
        description="Every loaded game has kicked off, or none are loaded yet."
        action={
          <BtnLink href="/admin/games" size="sm">
            Go to games
          </BtnLink>
        }
      />
    )}
  </Card>
);

const formatDeadline = (d: Date) =>
  d.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  });

const DEADLINE_SOURCE: Record<string, string> = {
  admin: "Set by an admin on the Bracket page",
  "season-config": "This season's configured deadline",
  "first-kickoff": "First game's kickoff (no deadline configured)",
};

/** The single deadline for every pick: the most important date in the pool. */
const DeadlineBanner: React.FC<{
  deadline: Overview["deadline"];
  incomplete: number;
  now: Date;
}> = ({ deadline, incomplete, now }) => {
  if (!deadline.at) {
    return (
      <div className="mb-6 flex flex-col gap-3 rounded-xl border border-brand/40 bg-brand/5 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <div className="text-lg font-semibold text-ink">
            No picks deadline yet
          </div>
          <div className="text-sm text-muted">
            Picks won&apos;t lock until a deadline is set or games are loaded.
          </div>
        </div>
        <BtnLink href="/admin/bracket" variant="primary">
          Set the deadline
        </BtnLink>
      </div>
    );
  }
  if (deadline.locked) {
    return (
      <div className="mb-6 flex flex-col gap-1 rounded-xl border border-line bg-white px-4 py-4 shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          <span aria-hidden className="text-2xl">
            🔒
          </span>
          <div>
            <div className="text-lg font-semibold text-ink">
              Picks locked, now public
            </div>
            <div className="text-sm text-muted">
              Locked {formatDeadline(deadline.at)}. Everyone can see
              everyone&apos;s picks.
            </div>
          </div>
        </div>
        <BtnLink href="/admin/picks-grid" size="sm">
          See all picks
        </BtnLink>
      </div>
    );
  }
  return (
    <div className="mb-6 flex flex-col gap-3 rounded-xl bg-primary px-4 py-4 text-white shadow-card sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <div>
        <div className="text-xs font-semibold uppercase tracking-wide text-white/70">
          Picks deadline · bowls and bracket
        </div>
        <div className="mt-0.5 text-lg font-semibold sm:text-xl">
          Picks lock {formatDeadline(deadline.at)}
          <span className="font-normal text-white/80">
            {" "}
            · in {countdown(deadline.at, now)}
          </span>
        </div>
        <div className="text-sm text-white/70">
          {deadline.source ? DEADLINE_SOURCE[deadline.source] : ""}. Picks stay
          private until then.
        </div>
      </div>
      {incomplete > 0 && (
        <Link
          href="/admin/participants?filter=incomplete"
          className="inline-flex shrink-0 items-center justify-center rounded-lg bg-white px-3.5 py-2 text-sm font-medium text-primary hover:bg-white/90"
        >
          {incomplete} still missing picks →
        </Link>
      )}
    </div>
  );
};

const BracketCard: React.FC<{
  bracket: Overview["bracket"];
  locked: boolean;
}> = ({ bracket, locked }) => {
  const status = locked
    ? { tone: "neutral" as const, label: "Locked" }
    : bracket.available
    ? { tone: "good" as const, label: "Open for picks" }
    : { tone: "warn" as const, label: "Waiting on seeds" };
  return (
    <Card
      title="Playoff bracket"
      action={<Badge tone={status.tone}>{status.label}</Badge>}
    >
      <div className="flex justify-between text-xs font-medium uppercase tracking-wide text-muted">
        <span>Seeds set</span>
        <span className="tabular-nums">
          {bracket.seedCount}/{bracket.seedsRequired}
        </span>
      </div>
      <ProgressBar
        value={bracket.seedCount}
        total={bracket.seedsRequired}
        className="mt-1.5"
      />
      <p className="mt-3 text-sm text-muted">
        {bracket.available
          ? "All 12 seeds are in, so everyone can fill out their bracket. It locks with the picks deadline."
          : "Participants can't fill out their bracket until all 12 seeds are entered."}
      </p>
      <BtnLink href="/admin/bracket" size="sm" className="mt-4 w-full">
        {bracket.available ? "Manage bracket" : "Set seeds"}
      </BtnLink>
    </Card>
  );
};

const ChampionCard: React.FC<{
  distribution: Overview["championDistribution"];
  picks: number;
  entries: number;
}> = ({ distribution, picks, entries }) => (
  <Card
    title="Champion picks"
    action={
      <span className="text-xs text-muted">
        {picks} of {entries} picked
      </span>
    }
  >
    {distribution.length === 0 ? (
      <EmptyState
        compact
        title="No champion picks yet"
        description="They'll show up here as people pick a national champion."
      />
    ) : (
      <ul className="space-y-3">
        {distribution.map((d) => (
          <li key={d.teamId}>
            <div className="flex items-center gap-2 text-sm">
              {d.team && <TeamLogo team={d.team} size={22} />}
              <span className="min-w-0 flex-1 truncate font-medium text-ink">
                {d.team?.name ?? "Unknown team"}
              </span>
              <span className="tabular-nums text-muted">{d.count}</span>
              <span className="w-10 text-right font-semibold tabular-nums text-ink">
                {d.pct}%
              </span>
            </div>
            <div className="ml-[30px] mt-1 h-1.5 overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-brand"
                style={{ width: `${d.pct}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

const ActivityCard: React.FC<{
  activity: Overview["recentActivity"];
  now: Date;
}> = ({ activity, now }) => (
  <Card
    title="Recent activity"
    action={
      <Link
        href="/admin/participants"
        className="text-xs font-medium text-primary hover:underline"
      >
        All entries →
      </Link>
    }
    bodyClassName="p-0"
  >
    {activity.length === 0 ? (
      <EmptyState
        compact
        title="No picks yet"
        description="As soon as someone makes a pick it shows up here."
      />
    ) : (
      <ul className="divide-y divide-line">
        {activity.map((a) => (
          <li
            key={a.key}
            className="flex items-center gap-3 px-4 py-2.5 text-sm sm:px-5"
          >
            {a.team ? (
              <TeamLogo team={a.team} size={24} />
            ) : (
              <span className="h-6 w-6" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate">
                <Link
                  href={`/admin/participants/${a.participantId}`}
                  className="font-medium text-ink hover:text-primary hover:underline"
                >
                  {a.participantName}
                </Link>{" "}
                <span className="text-muted">
                  {a.changed ? "switched to" : "picked"}
                </span>{" "}
                <span className="font-medium text-ink">
                  {a.team?.name ?? "a team"}
                </span>
              </div>
              <div className="truncate text-xs text-muted">{a.label}</div>
            </div>
            <time
              dateTime={a.at.toISOString()}
              title={formatDateTime(a.at)}
              className="shrink-0 text-xs text-muted"
            >
              {relativeTime(a.at, now)}
            </time>
          </li>
        ))}
      </ul>
    )}
  </Card>
);

const NoEntriesCard: React.FC = () => (
  <Card>
    <EmptyState
      icon="🏈"
      title="No entries yet"
      description="Share the picks page with the family. Anyone can join with just their email."
      action={
        <div className="flex flex-wrap justify-center gap-2">
          <CopyButton
            variant="primary"
            label="Copy link to the picks page"
            text={() => `${window.location.origin}/play`}
          />
          <BtnLink href="/admin/participants">Add someone manually</BtnLink>
        </div>
      }
    />
  </Card>
);

const AdminOverviewPage: NextPage = () => {
  const now = useNow();
  const { data, error, isLoading, refetch } =
    trpc.adminDashboard.overview.useQuery(undefined, {
      refetchInterval: 60_000,
    });

  let body: React.ReactNode;
  if (isLoading) {
    body = <PageSkeleton />;
  } else if (error || !data) {
    body = <ErrorState message={error?.message} onRetry={() => refetch()} />;
  } else {
    const { counts } = data;
    const pctComplete =
      counts.total === 0
        ? 0
        : Math.round((counts.complete / counts.total) * 100);
    body = (
      <>
        <PageHeader
          eyebrow={`${data.season.displayName} season`}
          title="Overview"
          description="Who's in, who still needs to pick, and anything that needs fixing before kickoff."
          actions={
            <>
              <BtnLink href="/admin/picks-grid">Picks grid</BtnLink>
              <BtnLink href="/admin/participants" variant="primary">
                Entries
              </BtnLink>
            </>
          }
        />
        <DeadlineBanner
          deadline={data.deadline}
          incomplete={counts.total - counts.complete}
          now={now}
        />
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Stat
            label="Entries"
            value={counts.total}
            href="/admin/participants"
            hint={
              counts.total > 0 ? (
                <span className="flex items-center gap-2">
                  <ProgressBar
                    value={counts.complete}
                    total={counts.total}
                    className="flex-1"
                  />
                  {pctComplete}% done
                </span>
              ) : (
                "Nobody has joined yet"
              )
            }
          />
          <Stat
            label="Complete"
            value={counts.complete}
            tone="good"
            href="/admin/participants?filter=complete"
            hint="Every open pick made"
          />
          <Stat
            label="In progress"
            value={counts.inProgress}
            tone={counts.inProgress > 0 ? "warn" : "default"}
            href="/admin/participants?filter=incomplete"
            hint="Started, still missing picks"
          />
          <Stat
            label="Not started"
            value={counts.notStarted}
            tone={counts.notStarted > 0 ? "bad" : "default"}
            href="/admin/participants?filter=not-started"
            hint="Joined, no picks yet"
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {counts.total === 0 && <NoEntriesCard />}
            <AttentionCard items={data.attention} />
            <ActivityCard activity={data.recentActivity} now={now} />
          </div>
          <div className="space-y-6">
            <NextKickoffCard game={data.nextGame} now={now} />
            <BracketCard bracket={data.bracket} locked={data.deadline.locked} />
            <ChampionCard
              distribution={data.championDistribution}
              picks={data.championPicks}
              entries={counts.total}
            />
          </div>
        </div>
      </>
    );
  }

  return <AdminLayout title="Overview">{body}</AdminLayout>;
};

export default AdminOverviewPage;
