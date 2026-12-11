import { type NextPage } from "next";
import Link from "next/link";
import React, { useMemo, useState } from "react";
import AdminLayout from "components/layouts/AdminLayout";
import {
  Badge,
  Btn,
  Card,
  EmptyState,
  ErrorState,
  PageHeader,
  PageSkeleton,
} from "components/admin/ui";
import { useToast } from "components/admin/toast";
import { trpc, type RouterOutputs } from "utils/trpc";

type Data = RouterOutputs["adminGroups"]["list"];
type Group = Data["groups"][number];
type Person = Data["participants"][number];

/** Search box that lists people not in the group yet, with an Add button. */
const AddMember: React.FC<{ group: Group; people: Person[] }> = ({
  group,
  people,
}) => {
  const utils = trpc.useContext();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const add = trpc.adminGroups.addMember.useMutation({
    onSuccess: (p) => {
      toast(`Added ${p.name} to ${group.name}`);
      setQuery("");
      utils.adminGroups.list.invalidate();
    },
    onError: (e) => toast(e.message, "error"),
  });

  const memberIds = useMemo(
    () => new Set(group.members.map((m) => m.id)),
    [group.members]
  );
  const q = query.trim().toLowerCase();
  const matches = q
    ? people
        .filter(
          (p) =>
            !memberIds.has(p.id) &&
            (p.name.toLowerCase().includes(q) ||
              p.email.toLowerCase().includes(q))
        )
        .slice(0, 6)
    : [];

  return (
    <div>
      <label
        htmlFor={`add-${group.id}`}
        className="text-sm font-medium text-ink"
      >
        Add someone
      </label>
      <input
        id={`add-${group.id}`}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search by name or email"
        autoComplete="off"
        className="mt-1 w-full rounded-lg border border-line px-3 py-2 text-base focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 sm:max-w-sm sm:text-sm"
      />
      {q && (
        <ul className="mt-2 divide-y divide-line rounded-lg border border-line sm:max-w-sm">
          {matches.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted">
              No one else matches &ldquo;{query.trim()}&rdquo;. People appear
              here once they&apos;ve entered the pool.
            </li>
          ) : (
            matches.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium text-ink">
                    {p.name}
                  </div>
                  <div className="truncate text-xs text-muted">{p.email}</div>
                </div>
                <Btn
                  size="sm"
                  variant="primary"
                  disabled={add.isLoading}
                  onClick={() =>
                    add.mutate({ groupId: group.id, participantId: p.id })
                  }
                >
                  Add
                </Btn>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
};

const GroupCard: React.FC<{ group: Group; people: Person[] }> = ({
  group,
  people,
}) => {
  const utils = trpc.useContext();
  const toast = useToast();
  const remove = trpc.adminGroups.removeMember.useMutation({
    onSuccess: () => utils.adminGroups.list.invalidate(),
    onError: (e) => toast(e.message, "error"),
  });
  const addBack = trpc.adminGroups.addMember.useMutation({
    onSuccess: () => utils.adminGroups.list.invalidate(),
  });

  // Names that appear more than once get their email shown so you can tell
  // duplicate entries apart.
  const nameCounts = people.reduce<Record<string, number>>(
    (acc, p) => ({ ...acc, [p.name]: (acc[p.name] ?? 0) + 1 }),
    {}
  );

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {group.name}
          <Badge>{group.members.length}</Badge>
        </span>
      }
      action={
        <Link
          href={`/${group.slug}`}
          target="_blank"
          className="text-sm font-medium text-primary hover:underline"
        >
          View standings ↗
        </Link>
      }
    >
      <p className="mb-4 text-sm text-muted">
        The <code className="text-ink">/{group.slug}</code> page shows the
        standings for just these people. It&apos;s only a view: it doesn&apos;t
        change scoring, and it isn&apos;t a team.
      </p>
      {group.members.length === 0 ? (
        <EmptyState
          compact
          title="Nobody in this group yet"
          description="Search below to add people."
        />
      ) : (
        <ul className="mb-5 divide-y divide-line rounded-lg border border-line">
          {group.members.map((m) => (
            <li
              key={m.id}
              className="flex items-center justify-between gap-3 px-3 py-2"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Link
                    href={`/admin/participants/${m.id}`}
                    className="text-sm font-medium text-ink hover:text-primary"
                  >
                    {m.name}
                  </Link>
                  {(nameCounts[m.name] ?? 0) > 1 && (
                    <Badge tone="warn">Same name as another entry</Badge>
                  )}
                </div>
                <div className="truncate text-xs text-muted">{m.email}</div>
              </div>
              <Btn
                size="sm"
                variant="ghost"
                aria-label={`Remove ${m.name} from ${group.name}`}
                disabled={remove.isLoading}
                onClick={() =>
                  remove.mutate(
                    { groupId: group.id, participantId: m.id },
                    {
                      onSuccess: () =>
                        toast(
                          <span>
                            Removed {m.name}.{" "}
                            <button
                              className="font-semibold underline"
                              onClick={() =>
                                addBack.mutate({
                                  groupId: group.id,
                                  participantId: m.id,
                                })
                              }
                            >
                              Undo
                            </button>
                          </span>
                        ),
                    }
                  )
                }
              >
                Remove
              </Btn>
            </li>
          ))}
        </ul>
      )}
      <AddMember group={group} people={people} />
    </Card>
  );
};

const GroupsPage: NextPage = () => {
  const { data, error, isLoading, refetch } = trpc.adminGroups.list.useQuery();

  let body: React.ReactNode;
  if (isLoading) {
    body = <PageSkeleton />;
  } else if (error || !data) {
    body = <ErrorState message={error?.message} onRetry={() => refetch()} />;
  } else if (data.groups.length === 0) {
    body = (
      <Card>
        <EmptyState
          title="No groups yet"
          description="Groups are created when the database is set up."
        />
      </Card>
    );
  } else {
    body = (
      <div className="space-y-4">
        {data.groups.map((g) => (
          <GroupCard key={g.id} group={g} people={data.participants} />
        ))}
      </div>
    );
  }

  return (
    <AdminLayout title="Groups">
      <div className="mx-auto max-w-3xl">
        <PageHeader
          title="Groups"
          description="Private standings views for a group of friends, like the Dawgfathers."
        />
        {body}
      </div>
    </AdminLayout>
  );
};

export default GroupsPage;
