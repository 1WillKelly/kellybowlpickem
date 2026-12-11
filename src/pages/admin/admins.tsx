import { type NextPage } from "next";
import React, { useState } from "react";
import AdminLayout from "components/layouts/AdminLayout";
import Dialog from "components/dialog/Dialog";
import {
  Badge,
  Btn,
  Card,
  ErrorState,
  PageHeader,
  PageSkeleton,
} from "components/admin/ui";
import { useToast } from "components/admin/toast";
import { formatDate } from "utils/relative-time";
import { trpc, type RouterOutputs } from "utils/trpc";

type Admin = RouterOutputs["adminAdmins"]["list"]["admins"][number];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** tRPC returns zod failures as JSON; show the first human message instead. */
const friendlyError = (message: string) => {
  try {
    const parsed = JSON.parse(message) as { message?: string }[];
    return parsed[0]?.message ?? message;
  } catch {
    return message;
  }
};

const AddAdminForm: React.FC = () => {
  const utils = trpc.useContext();
  const toast = useToast();
  const [email, setEmail] = useState("");
  const [touched, setTouched] = useState(false);
  const add = trpc.adminAdmins.add.useMutation({
    onSuccess: (admin) => {
      toast(`${admin.email} is now an admin`);
      setEmail("");
      setTouched(false);
      utils.adminAdmins.list.invalidate();
    },
  });
  const invalid = email.trim().length > 0 && !EMAIL_RE.test(email.trim());

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (!email.trim() || invalid) return;
        add.mutate({ email: email.trim() });
      }}
    >
      <label htmlFor="new-admin" className="text-sm font-medium text-ink">
        Google email address
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="new-admin"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            add.reset();
          }}
          onBlur={() => setTouched(true)}
          placeholder="name@gmail.com"
          autoComplete="off"
          aria-invalid={touched && invalid}
          className={`w-full rounded-lg border px-3 py-2 text-base focus:outline-none focus:ring-2 sm:max-w-sm sm:text-sm ${
            touched && invalid
              ? "border-incorrect focus:ring-incorrect/20"
              : "border-line focus:border-primary focus:ring-primary/20"
          }`}
        />
        <Btn
          type="submit"
          variant="primary"
          disabled={add.isLoading || !email.trim()}
        >
          {add.isLoading ? "Adding..." : "Add admin"}
        </Btn>
      </div>
      {touched && invalid ? (
        <p className="text-sm text-incorrect">
          Enter a full email address, like name@gmail.com
        </p>
      ) : add.error ? (
        <p className="text-sm text-incorrect">
          {friendlyError(add.error.message)}
        </p>
      ) : (
        <p className="text-sm text-muted">
          Use the address they sign in to Google with. They&apos;ll have access
          as soon as they sign in at <span className="font-medium">/admin</span>
          .
        </p>
      )}
    </form>
  );
};

const AdminsPage: NextPage = () => {
  const { data, error, isLoading, refetch } = trpc.adminAdmins.list.useQuery();
  const utils = trpc.useContext();
  const toast = useToast();
  const [removing, setRemoving] = useState<Admin>();
  const remove = trpc.adminAdmins.remove.useMutation({
    onSuccess: () => {
      toast(`Removed ${removing?.email ?? "admin"}`);
      setRemoving(undefined);
      utils.adminAdmins.list.invalidate();
    },
  });

  let body: React.ReactNode;
  if (isLoading) {
    body = <PageSkeleton />;
  } else if (error || !data) {
    body = <ErrorState message={error?.message} onRetry={() => refetch()} />;
  } else {
    body = (
      <div className="space-y-6">
        {data.devOpenAccess && (
          <div className="rounded-xl border border-brand/30 bg-brand/5 px-4 py-3 text-sm text-ink">
            <span className="font-semibold">Development mode:</span> no
            ADMIN_ALLOWED_EMAILS is configured, so any signed-in Google account
            can use the admin pages on this machine. Production always requires
            the list below.
          </div>
        )}
        <Card title="Add an admin">
          {/* Remount when the list changes so a stale error doesn't linger */}
          <AddAdminForm key={data.admins.map((a) => a.email).join(",")} />
        </Card>
        <Card
          title="Current admins"
          action={
            <span className="text-xs text-muted">{data.admins.length}</span>
          }
          bodyClassName="p-0"
        >
          {data.admins.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted">
              No admins are configured yet. Add the first one above.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {data.admins.map((admin) => (
                <li
                  key={admin.id}
                  className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate font-medium text-ink">
                        {admin.email}
                      </span>
                      {admin.isYou && <Badge tone="info">You</Badge>}
                    </div>
                    <div className="mt-0.5 text-xs text-muted">
                      {admin.source === "environment" ? (
                        "Configured in environment (ADMIN_ALLOWED_EMAILS)"
                      ) : (
                        <>
                          Added
                          {admin.addedBy ? ` by ${admin.addedBy}` : ""}
                          {admin.createdAt
                            ? ` on ${formatDate(admin.createdAt)}`
                            : ""}
                        </>
                      )}
                    </div>
                  </div>
                  <div className="shrink-0">
                    {admin.source === "environment" ? (
                      <span
                        className="text-xs text-muted"
                        title="Change the ADMIN_ALLOWED_EMAILS environment variable to remove this admin"
                      >
                        Can&apos;t be removed here
                      </span>
                    ) : admin.isYou ? (
                      <span className="text-xs text-muted">
                        Ask another admin to remove you
                      </span>
                    ) : (
                      <Btn
                        size="sm"
                        variant="danger"
                        onClick={() => {
                          remove.reset();
                          setRemoving(admin);
                        }}
                      >
                        Remove
                      </Btn>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="How admin access works">
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            <li>
              Admins sign in with Google at{" "}
              <span className="font-medium text-ink">/admin</span>. Their Google
              email must be on this list.
            </li>
            <li>
              Someone who signs in before being added sees a screen telling them
              to ask an admin. Add them here and have them reload.
            </li>
            <li>
              Admins can see and edit everyone&apos;s picks, so only add people
              you trust to run the pool.
            </li>
          </ul>
        </Card>
      </div>
    );
  }

  return (
    <AdminLayout title="Admins">
      <PageHeader
        title="Admins"
        description="People who can sign in to these admin pages."
      />
      <div className="max-w-3xl">{body}</div>
      {removing && (
        <Dialog
          open
          title="Remove admin?"
          onClose={() => setRemoving(undefined)}
          onSubmit={() => remove.mutate({ id: removing.id })}
          primaryButtonText={remove.isLoading ? "Removing..." : "Remove"}
          pending={remove.isLoading}
          error={remove.error?.message}
          danger
        >
          <p>
            <span className="font-semibold">{removing.email}</span> will lose
            access to the admin pages. You can add them back any time.
          </p>
        </Dialog>
      )}
    </AdminLayout>
  );
};

export default AdminsPage;
