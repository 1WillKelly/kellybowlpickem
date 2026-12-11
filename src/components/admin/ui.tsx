import Link from "next/link";
import React, { useCallback, useEffect, useRef, useState } from "react";
import TeamLogo from "components/TeamLogo";
import { type LogoTeam } from "utils/team-logo";

/* Shared building blocks for the admin pages. */

export const PageHeader: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  eyebrow?: React.ReactNode;
}> = ({ title, description, actions, eyebrow }) => (
  <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div className="min-w-0">
      {eyebrow && <div className="mb-1 text-sm text-muted">{eyebrow}</div>}
      <h1 className="text-2xl font-semibold tracking-tight text-ink">
        {title}
      </h1>
      {description && (
        <p className="mt-1 max-w-2xl text-sm text-muted">{description}</p>
      )}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
);

export const Card: React.FC<
  React.PropsWithChildren<{
    title?: React.ReactNode;
    action?: React.ReactNode;
    className?: string;
    bodyClassName?: string;
  }>
> = ({ title, action, className, bodyClassName, children }) => (
  <section
    className={`rounded-xl border border-line bg-white shadow-card ${
      className ?? ""
    }`}
  >
    {(title || action) && (
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <h2 className="text-sm font-semibold text-ink">{title}</h2>
        {action}
      </div>
    )}
    <div className={bodyClassName ?? "p-4 sm:p-5"}>{children}</div>
  </section>
);

type BtnVariant = "primary" | "secondary" | "ghost" | "danger";
type BtnSize = "sm" | "md";

const btnClasses = (variant: BtnVariant, size: BtnSize, extra?: string) =>
  [
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50",
    size === "sm" ? "px-2.5 py-1.5 text-xs" : "px-3.5 py-2 text-sm",
    variant === "primary"
      ? "bg-primary text-white hover:bg-primary/90"
      : variant === "secondary"
      ? "border border-line bg-white text-ink hover:bg-header-bg"
      : variant === "danger"
      ? "border border-incorrect/30 bg-white text-incorrect hover:bg-incorrect/5"
      : "text-primary hover:bg-primary/5",
    extra ?? "",
  ].join(" ");

export const Btn: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: BtnVariant;
    size?: BtnSize;
  }
> = ({ variant = "secondary", size = "md", className, ...props }) => (
  <button
    type="button"
    {...props}
    className={btnClasses(variant, size, className)}
  />
);

export const BtnLink: React.FC<
  React.PropsWithChildren<{
    href: string;
    variant?: BtnVariant;
    size?: BtnSize;
    className?: string;
  }>
> = ({ href, variant = "secondary", size = "md", className, children }) => (
  <Link href={href} className={btnClasses(variant, size, className)}>
    {children}
  </Link>
);

type Tone = "neutral" | "good" | "warn" | "bad" | "info";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-header-bg text-muted ring-line",
  good: "bg-correct/10 text-correct ring-correct/20",
  warn: "bg-brand/10 text-[#9a5b00] ring-brand/25",
  bad: "bg-incorrect/10 text-incorrect ring-incorrect/20",
  info: "bg-primary/10 text-primary ring-primary/20",
};

export const Badge: React.FC<
  React.PropsWithChildren<{ tone?: Tone; className?: string; title?: string }>
> = ({ tone = "neutral", className, title, children }) => (
  <span
    title={title}
    className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${
      toneClasses[tone]
    } ${className ?? ""}`}
  >
    {children}
  </span>
);

export type EntryStatus = "complete" | "in-progress" | "not-started";

export const STATUS_LABEL: Record<EntryStatus, string> = {
  complete: "Complete",
  "in-progress": "In progress",
  "not-started": "Not started",
};

export const StatusBadge: React.FC<{ status: EntryStatus }> = ({ status }) => (
  <Badge
    tone={
      status === "complete" ? "good" : status === "in-progress" ? "warn" : "bad"
    }
  >
    <span
      aria-hidden
      className={`h-1.5 w-1.5 rounded-full ${
        status === "complete"
          ? "bg-correct"
          : status === "in-progress"
          ? "bg-brand"
          : "bg-incorrect"
      }`}
    />
    {STATUS_LABEL[status]}
  </Badge>
);

export const EmptyState: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  icon?: React.ReactNode;
  compact?: boolean;
}> = ({ title, description, action, icon, compact }) => (
  <div
    className={`flex flex-col items-center text-center ${
      compact ? "py-6" : "py-12"
    }`}
  >
    {icon && <div className="mb-3 text-3xl">{icon}</div>}
    <div className="font-medium text-ink">{title}</div>
    {description && (
      <p className="mt-1 max-w-md text-sm text-muted">{description}</p>
    )}
    {action && <div className="mt-4">{action}</div>}
  </div>
);

export const ErrorState: React.FC<{
  message?: string;
  onRetry?: () => void;
}> = ({ message, onRetry }) => (
  <Card>
    <EmptyState
      title="Couldn't load this page"
      description={message ?? "Something went wrong talking to the server."}
      action={
        onRetry && (
          <Btn variant="primary" onClick={onRetry}>
            Try again
          </Btn>
        )
      }
    />
  </Card>
);

export const Skeleton: React.FC<{ className?: string }> = ({ className }) => (
  <div
    className={`animate-pulse rounded-lg bg-line/60 ${className ?? "h-4"}`}
  />
);

export const PageSkeleton: React.FC = () => (
  <div className="space-y-4" aria-busy="true" aria-label="Loading">
    <Skeleton className="h-8 w-56" />
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <Skeleton key={i} className="h-24" />
      ))}
    </div>
    <Skeleton className="h-64" />
  </div>
);

export const ProgressBar: React.FC<{
  value: number;
  total: number;
  className?: string;
}> = ({ value, total, className }) => {
  const pct = total === 0 ? 0 : Math.min(100, (value / total) * 100);
  return (
    <div
      className={`h-1.5 overflow-hidden rounded-full bg-line ${
        className ?? ""
      }`}
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={total}
    >
      <div
        className={`h-full rounded-full ${
          pct >= 100 ? "bg-correct" : "bg-primary"
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};

export const TeamChip: React.FC<{
  team: LogoTeam | null | undefined;
  size?: number;
  label?: React.ReactNode;
  className?: string;
  empty?: React.ReactNode;
}> = ({ team, size = 20, label, className, empty }) => {
  if (!team) {
    return <span className="text-sm text-muted/70">{empty ?? "—"}</span>;
  }
  return (
    <span
      className={`inline-flex min-w-0 items-center gap-2 ${className ?? ""}`}
    >
      <TeamLogo team={team} size={size} />
      <span className="truncate">{label ?? team.name}</span>
    </span>
  );
};

/** Re-renders every `intervalMs` so relative times stay fresh. */
export const useNow = (intervalMs = 30_000): Date => {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
};

const copyText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers / insecure contexts
    const el = document.createElement("textarea");
    el.value = text;
    el.setAttribute("readonly", "");
    el.style.position = "fixed";
    el.style.opacity = "0";
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand("copy");
    el.remove();
    return ok;
  }
};

/** Copy to clipboard with a short-lived "copied" flag for feedback. */
export const useCopy = (resetMs = 1800) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(
    async (text: string, key = "default") => {
      const ok = await copyText(text);
      if (ok) {
        setCopiedKey(key);
        clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopiedKey(null), resetMs);
      }
      return ok;
    },
    [resetMs]
  );
  return { copy, copiedKey };
};

export const CopyButton: React.FC<{
  text: string | (() => string);
  label: React.ReactNode;
  copiedLabel?: React.ReactNode;
  variant?: BtnVariant;
  size?: BtnSize;
  disabled?: boolean;
  title?: string;
  className?: string;
}> = ({
  text,
  label,
  copiedLabel = "Copied!",
  variant = "secondary",
  size = "md",
  disabled,
  title,
  className,
}) => {
  const { copy, copiedKey } = useCopy();
  const copied = copiedKey !== null;
  return (
    <Btn
      variant={variant}
      size={size}
      disabled={disabled}
      title={title}
      className={`${copied ? "!text-correct" : ""} ${className ?? ""}`}
      onClick={() => copy(typeof text === "function" ? text() : text)}
    >
      <span aria-live="polite">{copied ? <>✓ {copiedLabel}</> : label}</span>
    </Btn>
  );
};

export const Stat: React.FC<{
  label: React.ReactNode;
  value: React.ReactNode;
  hint?: React.ReactNode;
  href?: string;
  tone?: "default" | "good" | "warn" | "bad";
}> = ({ label, value, hint, href, tone = "default" }) => {
  const content = (
    <>
      <div className="text-xs font-medium uppercase tracking-wide text-muted">
        {label}
      </div>
      <div
        className={`mt-1 text-3xl font-semibold tabular-nums ${
          tone === "good"
            ? "text-correct"
            : tone === "warn"
            ? "text-[#9a5b00]"
            : tone === "bad"
            ? "text-incorrect"
            : "text-ink"
        }`}
      >
        {value}
      </div>
      {hint && <div className="mt-1 text-xs text-muted">{hint}</div>}
    </>
  );
  const classes =
    "block rounded-xl border border-line bg-white p-4 shadow-card transition-colors";
  return href ? (
    <Link href={href} className={`${classes} hover:border-primary/40`}>
      {content}
    </Link>
  ) : (
    <div className={classes}>{content}</div>
  );
};
