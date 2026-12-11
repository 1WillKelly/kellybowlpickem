import { type NextPage } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useState } from "react";
import AdminLayout from "components/layouts/AdminLayout";
import EditParticipantDialog from "components/dialog/EditParticipantDialog";
import DeleteParticipantDialog from "components/dialog/DeleteParticipantDialog";
import TeamLogo from "components/TeamLogo";
import {
  Badge,
  Btn,
  BtnLink,
  Card,
  CopyButton,
  EmptyState,
  ErrorState,
  PageSkeleton,
  ProgressBar,
  StatusBadge,
  TeamChip,
  useNow,
} from "components/admin/ui";
import {
  CopyInviteButton,
  EntryMoreMenu,
  useOpenAsParticipant,
} from "components/admin/EntryActions";
import {
  countdown,
  formatDate,
  formatDateTime,
  relativeTime,
} from "utils/relative-time";
import { trpc, type RouterOutputs } from "utils/trpc";

type Detail = RouterOutputs["adminDashboard"]["participant"];
type BowlRow = Detail["bowlPicks"][number];

const BowlStatus: React.FC<{ row: BowlRow }> = ({ row }) => {
  switch (row.status) {
    case "correct":
      return (
        <Badge tone="good">✓ Correct · +{row.pick?.settledPoints ?? 0}</Badge>
      );
    case "incorrect":
      return <Badge tone="bad">✗ Incorrect · 0</Badge>;
    case "missed":
      return <Badge tone="bad">Missed</Badge>;
    case "unsettled":
      return (
        <Badge
          tone="warn"
          title="Final score is in; run Sync → Scores to settle"
        >
          Final · not scored
        </Badge>
      );
    case "locked":
      return <Badge tone="neutral">🔒 Locked</Badge>;
    case "open":
      return row.pick ? (
        <Badge tone="info">Open</Badge>
      ) : (
        <Badge tone="warn">Needs pick</Badge>
      );
  }
};

const SummaryItem: React.FC<{
  label: string;
  children: React.ReactNode;
}> = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-xs font-medium uppercase tracking-wide text-muted">
      {label}
    </dt>
    <dd className="mt-1 text-sm text-ink">{children}</dd>
  </div>
);

const BowlPicksCard: React.FC<{ rows: BowlRow[]; now: Date }> = ({
  rows,
  now,
}) => (
  <Card
    title="Bowl picks"
    action={
      <span className="text-xs text-muted">
        {rows.filter((r) => r.pick).length} of {rows.length} picked
      </span>
    }
    bodyClassName="p-0"
  >
    {rows.length === 0 ? (
      <EmptyState
        compact
        title="No bowl games loaded"
        description="Sync games (Sync menu, top right) or load placeholders on the Games page."
        action={
          <BtnLink href="/admin/games" size="sm">
            Go to games
          </BtnLink>
        }
      />
    ) : (
      <>
        {/* Phone */}
        <ul className="divide-y divide-line md:hidden">
          {rows.map((row) => (
            <li key={row.game.id} className="px-4 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink">
                    {row.game.name ?? "Bowl game"}
                  </div>
                  <div className="text-xs text-muted">
                    {formatDateTime(row.game.startDate)}
                  </div>
                </div>
                <BowlStatus row={row} />
              </div>
              <div className="mt-2 flex items-center justify-between gap-2 text-sm">
                <TeamChip
                  team={row.pick?.team}
                  size={22}
                  empty={<span className="text-muted">No pick</span>}
                />
                {row.pick && (
                  <span className="shrink-0 text-xs text-muted">
                    {row.pick.pointValue ?? "?"} pts
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
        {/* Desktop */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full text-sm">
            <thead className="border-b border-line bg-header-bg text-left text-xs font-semibold uppercase tracking-wide text-muted">
              <tr>
                <th className="py-2.5 pl-5 pr-3">Game</th>
                <th className="px-3 py-2.5">Kickoff</th>
                <th className="px-3 py-2.5">Pick</th>
                <th className="px-3 py-2.5 text-right">Pts</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="py-2.5 pl-3 pr-5">Last changed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((row) => (
                <tr
                  key={row.game.id}
                  className={
                    row.status === "correct"
                      ? "bg-correct/[0.04]"
                      : row.status === "incorrect" || row.status === "missed"
                      ? "bg-incorrect/[0.03]"
                      : row.status === "open" && !row.pick
                      ? "bg-brand/[0.05]"
                      : undefined
                  }
                >
                  <td className="py-2.5 pl-5 pr-3">
                    <div className="font-medium text-ink">
                      {row.game.name ?? "Bowl game"}
                    </div>
                    <div className="text-xs text-muted">
                      {row.game.awayTeam.name} vs {row.game.homeTeam.name}
                      {row.game.completed &&
                        row.game.homeScore !== null &&
                        row.game.awayScore !== null &&
                        ` · Final ${row.game.awayScore}–${row.game.homeScore}`}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-muted">
                    {formatDateTime(row.game.startDate)}
                  </td>
                  <td className="px-3 py-2.5">
                    <TeamChip
                      team={row.pick?.team}
                      size={22}
                      className="font-medium text-ink"
                      empty={<span className="text-muted">No pick</span>}
                    />
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-muted">
                    {row.pick ? row.pick.pointValue ?? "?" : "—"}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5">
                    <BowlStatus row={row} />
                  </td>
                  <td className="whitespace-nowrap py-2.5 pl-3 pr-5 text-muted">
                    {row.pick ? (
                      <time title={formatDateTime(row.pick.updatedAt)}>
                        {relativeTime(row.pick.updatedAt, now)}
                      </time>
                    ) : (
                      "—"
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    )}
  </Card>
);

const BracketCard: React.FC<{ detail: Detail; now: Date }> = ({
  detail,
  now,
}) => {
  const anyPicks = detail.bracketRounds.some((r) =>
    r.slots.some((s) => s.team)
  );
  return (
    <Card
      title="Playoff bracket"
      action={
        <span className="text-xs text-muted">
          {detail.progress.bracketPicked}/11 picked
          {detail.deadline &&
            (detail.deadline > now
              ? ` · locks in ${countdown(detail.deadline, now)}`
              : " · locked")}
        </span>
      }
    >
      {!detail.bracketAvailable && !anyPicks ? (
        <EmptyState
          compact
          title="Bracket isn't open yet"
          description="Participants can fill out their bracket once all 12 playoff seeds are set."
          action={
            <BtnLink href="/admin/bracket" size="sm">
              Set seeds
            </BtnLink>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {detail.bracketRounds.map((round) => (
            <div key={round.round}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">
                {round.label}
              </h3>
              <ul className="space-y-2">
                {round.slots.map((slot) => (
                  <li
                    key={slot.slot}
                    className={`rounded-lg border px-3 py-2 ${
                      slot.result === "correct"
                        ? "border-correct/40 bg-correct/5"
                        : slot.result === "incorrect"
                        ? "border-incorrect/30 bg-incorrect/5"
                        : slot.slot === "F"
                        ? "border-brand/40 bg-brand/5"
                        : "border-line bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs text-muted">
                      <span>{slot.slot === "F" ? "Champion" : slot.label}</span>
                      {slot.result === "correct" && (
                        <span className="font-medium text-correct">✓</span>
                      )}
                      {slot.result === "incorrect" && (
                        <span className="font-medium text-incorrect">✗</span>
                      )}
                      {slot.slot === "F" && !slot.result && (
                        <span>{slot.points} pts</span>
                      )}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-sm">
                      {slot.team ? (
                        <>
                          <TeamLogo team={slot.team} size={22} />
                          <span className="truncate font-medium text-ink">
                            {slot.team.name}
                          </span>
                          {slot.team.seed && (
                            <span className="shrink-0 text-xs text-muted">
                              #{slot.team.seed}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted/70">Not picked</span>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

const ParticipantDetailPage: NextPage = () => {
  const router = useRouter();
  const id = typeof router.query.id === "string" ? router.query.id : "";
  const now = useNow();
  const { data, error, isLoading, refetch } =
    trpc.adminDashboard.participant.useQuery(
      { participantId: id },
      { enabled: id.length > 0, retry: false }
    );
  const openAs = useOpenAsParticipant();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  let body: React.ReactNode;
  if (isLoading) {
    body = <PageSkeleton />;
  } else if (error?.data?.code === "NOT_FOUND") {
    body = (
      <Card>
        <EmptyState
          title="Entry not found"
          description={error.message}
          action={
            <BtnLink href="/admin/participants" variant="primary">
              Back to entries
            </BtnLink>
          }
        />
      </Card>
    );
  } else if (error || !data) {
    body = <ErrorState message={error?.message} onRetry={() => refetch()} />;
  } else {
    const p = data.progress;
    body = (
      <>
        <div className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-ink">
                {data.name}
              </h1>
              <StatusBadge status={p.status} />
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
              <span className="flex items-center gap-1">
                {data.email}
                <CopyButton
                  text={data.email}
                  label="Copy"
                  copiedLabel="Copied"
                  size="sm"
                  variant="ghost"
                />
              </span>
              {data.team && (
                <span>
                  Team <span className="text-ink">{data.team}</span>
                </span>
              )}
              <span>Joined {formatDate(data.createdAt)}</span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <CopyInviteButton entry={data} size="md" />
            <Btn variant="primary" onClick={() => openAs(data)}>
              Open as participant ↗
            </Btn>
            <Btn onClick={() => setEditing(true)}>Edit</Btn>
            <EntryMoreMenu
              entry={data}
              onEdit={() => setEditing(true)}
              onDelete={() => setDeleting(true)}
            />
          </div>
        </div>

        {p.missing > 0 && (
          <div className="mb-6 flex flex-col gap-3 rounded-xl border border-brand/30 bg-brand/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-ink">
              <span className="font-semibold">
                Missing {p.missing} open pick{p.missing === 1 ? "" : "s"}.
              </span>{" "}
              {p.nextMissingLocksAt && (
                <span className="text-muted">
                  The next one locks {relativeTime(p.nextMissingLocksAt, now)} (
                  {formatDateTime(p.nextMissingLocksAt)}).
                </span>
              )}
            </div>
            <div className="flex shrink-0 gap-2">
              <CopyInviteButton entry={data} label="Copy link to send" />
              <Btn size="sm" variant="primary" onClick={() => openAs(data)}>
                Fill in for them ↗
              </Btn>
            </div>
          </div>
        )}

        <Card className="mb-6">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
            <SummaryItem label="Bowl picks">
              <span className="font-semibold tabular-nums">
                {p.bowlPicked}/{p.bowlTotal}
              </span>
              <ProgressBar
                value={p.bowlPicked}
                total={p.bowlTotal}
                className="mt-1.5 max-w-[8rem]"
              />
            </SummaryItem>
            <SummaryItem label="Bracket">
              <span className="font-semibold tabular-nums">
                {p.bracketPicked}/11
              </span>
              <ProgressBar
                value={p.bracketPicked}
                total={11}
                className="mt-1.5 max-w-[8rem]"
              />
            </SummaryItem>
            <SummaryItem label="Champion">
              <TeamChip
                team={data.champion}
                size={22}
                className="font-medium"
                empty="Not picked"
              />
            </SummaryItem>
            <SummaryItem label="Points">
              {data.points !== null ? (
                <>
                  <span className="font-semibold tabular-nums">
                    {data.points}
                  </span>
                  <span className="text-muted">
                    {" "}
                    of {data.possiblePoints} possible
                  </span>
                </>
              ) : (
                <span className="text-muted">Not scored yet</span>
              )}
            </SummaryItem>
            <SummaryItem label="Last activity">
              {data.lastActivity ? (
                <span title={formatDateTime(data.lastActivity)}>
                  {relativeTime(data.lastActivity, now)}
                </span>
              ) : (
                <span className="text-muted">No picks yet</span>
              )}
            </SummaryItem>
          </dl>
        </Card>

        <div className="space-y-6">
          <BowlPicksCard rows={data.bowlPicks} now={now} />
          <BracketCard detail={data} now={now} />
        </div>

        {editing && (
          <EditParticipantDialog
            open
            participant={data}
            onClose={() => setEditing(false)}
          />
        )}
        {deleting && (
          <DeleteParticipantDialog
            open
            participant={data}
            onClose={() => setDeleting(false)}
            onDeleted={() => router.push("/admin/participants")}
          />
        )}
      </>
    );
  }

  return (
    <AdminLayout title={data?.name ?? "Entry"}>
      <Link
        href="/admin/participants"
        className="mb-4 inline-flex items-center gap-1 text-sm font-medium text-muted hover:text-primary"
      >
        ← All entries
      </Link>
      {body}
    </AdminLayout>
  );
};

export default ParticipantDetailPage;
