import Image from "next/image";
import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import React from "react";
import { CopyButton } from "components/admin/ui";
import FootballLogo from "../../../public/images/football-logo.png";

const Shell: React.FC<React.PropsWithChildren> = ({ children }) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-header-bg px-4 py-10">
    <div className="w-full max-w-md rounded-xl border border-line bg-white p-6 shadow-card sm:p-8">
      <div className="mb-6 flex items-center gap-3">
        <Image src={FootballLogo.src} alt="" width={44} height={28} />
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-brand">
            Bowl Pick&apos;em
          </div>
          <div className="text-sm font-medium text-muted">Admin</div>
        </div>
      </div>
      {children}
    </div>
    <p className="mt-6 text-sm text-muted">
      Looking for your own picks?{" "}
      <Link href="/play" className="font-medium text-primary hover:underline">
        Go to your picks
      </Link>
    </p>
  </div>
);

const GoogleMark: React.FC = () => (
  <svg aria-hidden viewBox="0 0 48 48" className="h-5 w-5">
    <path
      fill="#FFC107"
      d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"
    />
    <path
      fill="#FF3D00"
      d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"
    />
    <path
      fill="#4CAF50"
      d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"
    />
    <path
      fill="#1976D2"
      d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"
    />
  </svg>
);

export const AdminSignInScreen: React.FC = () => (
  <Shell>
    <h1 className="text-2xl font-semibold tracking-tight text-ink">
      Sign in to the admin tools
    </h1>
    <p className="mt-2 text-sm text-muted">
      Track who has made their picks, look at anyone&apos;s entry, send
      reminders, and manage games, the playoff bracket and scoring.
    </p>
    <button
      type="button"
      onClick={() => signIn("google")}
      className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink shadow-sm transition-colors hover:bg-header-bg focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
    >
      <GoogleMark />
      Sign in with Google
    </button>
    <div className="mt-6 rounded-lg bg-header-bg px-4 py-3 text-sm text-muted ring-1 ring-inset ring-line">
      <span className="font-medium text-ink">New admin?</span> Your Google email
      has to be added by an existing admin first (on the{" "}
      <span className="font-medium text-ink">Admins</span> page). Once it&apos;s
      added, sign in here.
    </div>
  </Shell>
);

export const NotAdminScreen: React.FC<{ email: string | null | undefined }> = ({
  email,
}) => (
  <Shell>
    <h1 className="text-2xl font-semibold tracking-tight text-ink">
      You&apos;re not an admin yet
    </h1>
    <p className="mt-2 text-sm text-muted">You&apos;re signed in as</p>
    <div className="mt-1 flex items-center justify-between gap-2 rounded-lg bg-header-bg px-3 py-2 ring-1 ring-inset ring-line">
      <span className="truncate font-medium text-ink">
        {email ?? "an account without an email"}
      </span>
      {email && (
        <CopyButton text={email} label="Copy" size="sm" variant="ghost" />
      )}
    </div>
    <p className="mt-3 text-sm text-muted">
      That email isn&apos;t on the admin list.
    </p>
    <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm text-ink">
      <li>
        Send this email address to someone who already runs the pool and ask
        them to add you on the{" "}
        <span className="font-medium">Admin → Admins</span> page.
      </li>
      <li>Once they&apos;ve added you, reload this page.</li>
    </ol>
    <div className="mt-6 flex flex-col gap-2 sm:flex-row">
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary/90"
      >
        I&apos;ve been added, reload
      </button>
      <button
        type="button"
        onClick={() => signOut()}
        className="flex-1 rounded-lg border border-line bg-white px-4 py-2.5 text-sm font-medium text-ink hover:bg-header-bg"
      >
        Sign out
      </button>
    </div>
    <p className="mt-4 text-xs text-muted">
      Signed in with the wrong Google account? Sign out and pick the right one.
    </p>
  </Shell>
);

export const AdminErrorScreen: React.FC<{
  message?: string;
  onRetry: () => void;
}> = ({ message, onRetry }) => (
  <Shell>
    <h1 className="text-xl font-semibold text-ink">
      Couldn&apos;t check your admin access
    </h1>
    <p className="mt-2 text-sm text-muted">
      {message ?? "The server didn't respond."} Check your connection and try
      again.
    </p>
    <button
      type="button"
      onClick={onRetry}
      className="mt-6 w-full rounded-lg bg-primary px-4 py-2.5 text-sm font-medium text-white hover:bg-primary/90"
    >
      Try again
    </button>
  </Shell>
);
