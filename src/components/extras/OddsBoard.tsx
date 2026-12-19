import React, { useState } from "react";
import { type RouterOutputs } from "utils/trpc";

type Odds = RouterOutputs["extras"]["odds"];
type Person = Odds["participants"][number];

const pct = (p: number): string => {
  if (p >= 0.995 && p < 1) return ">99%";
  if (p >= 0.1) return `${Math.round(p * 100)}%`;
  if (p >= 0.001) return `${(p * 100).toFixed(1)}%`;
  if (p > 0) return "<0.1%";
  return "0%";
};

const fmtPts = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");

const Row: React.FC<{
  person: Person;
  place: number;
  isMe: boolean;
  open: boolean;
  onToggle: () => void;
  maxChance: number;
}> = ({ person, place, isMe, open, onToggle, maxChance }) => {
  const out = person.eliminated || person.winChance === 0;
  return (
    <li
      className={`border-b border-line last:border-b-0 ${
        isMe ? "bg-primary/5" : ""
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex w-full items-center gap-3 px-3 py-3 text-left sm:px-4"
      >
        <span className="w-6 shrink-0 text-center text-sm font-medium text-brand">
          {place}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-2">
            <span
              className={`truncate font-medium ${
                out ? "text-muted" : "text-ink"
              }`}
            >
              {person.name}
            </span>
            {isMe && (
              <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                You
              </span>
            )}
          </span>
          <span className="mt-1 block text-xs text-muted">
            {fmtPts(person.points)} pts · max {fmtPts(person.maxPoints)}
          </span>
          {/* Win chance bar, scaled to the favorite */}
          <span className="mt-1.5 block h-1.5 w-full max-w-[220px] overflow-hidden rounded-full bg-line/60">
            <span
              className="block h-full rounded-full bg-primary transition-[width] duration-500"
              style={{
                width: `${
                  maxChance > 0 ? (person.winChance / maxChance) * 100 : 0
                }%`,
              }}
            />
          </span>
        </span>
        <span className="shrink-0 text-right">
          <span
            className={`block text-lg font-semibold tabular-nums ${
              out ? "text-muted" : "text-ink"
            }`}
          >
            {person.eliminated ? "Out" : pct(person.winChance)}
          </span>
          <span className="block text-xs text-muted">
            Top 3: {pct(person.podiumChance)}
          </span>
        </span>
        <span
          aria-hidden
          className={`shrink-0 text-muted transition-transform ${
            open ? "rotate-90" : ""
          }`}
        >
          ›
        </span>
      </button>
      {open && (
        <div className="px-3 pb-4 pl-12 text-sm sm:px-4 sm:pl-[52px]">
          {person.eliminated ? (
            <p className="text-muted">
              Even if every remaining pick hits, {fmtPts(person.maxPoints)}{" "}
              points can&apos;t catch the leader. Play for pride.
            </p>
          ) : person.rootFor.length === 0 ? (
            <p className="text-muted">
              No remaining game moves the needle much.
            </p>
          ) : (
            <>
              <p className="mb-2 font-medium text-ink">Root for</p>
              <ul className="space-y-1.5">
                {person.rootFor.map((r) => (
                  <li
                    key={r.key}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="min-w-0">
                      <span className="font-medium text-ink">{r.teamName}</span>{" "}
                      <span className="text-muted">in the {r.label}</span>
                    </span>
                    <span className="shrink-0 font-medium tabular-nums text-correct">
                      +{pct(r.swing)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-muted">
                How much their win chance goes up if that team wins.
              </p>
            </>
          )}
        </div>
      )}
    </li>
  );
};

const OddsBoard: React.FC<{ data: Odds }> = ({ data }) => {
  const [openId, setOpenId] = useState<string | null>(data.meId ?? null);
  const maxChance = Math.max(0, ...data.participants.map((p) => p.winChance));
  const me = data.participants.find((p) => p.id === data.meId);

  return (
    <div>
      {me && (
        <div className="mx-3 mb-4 rounded-xl border border-line bg-white p-4 shadow-card min-[601px]:mx-0">
          <div className="text-sm text-muted">Your chance to win</div>
          <div className="mt-1 text-3xl font-semibold tracking-tight text-ink">
            {me.eliminated ? "Out" : pct(me.winChance)}
          </div>
          {!me.eliminated && me.rootFor[0] && (
            <div className="mt-1 text-sm text-muted">
              Biggest help: <strong>{me.rootFor[0].teamName}</strong> in the{" "}
              {me.rootFor[0].label} (+{pct(me.rootFor[0].swing)})
            </div>
          )}
        </div>
      )}
      <ol className="overflow-hidden border-y border-line bg-white min-[601px]:rounded-xl min-[601px]:border min-[601px]:shadow-card">
        {data.participants.map((p, i) => (
          <Row
            key={p.id}
            person={p}
            place={i + 1}
            isMe={p.id === data.meId}
            open={openId === p.id}
            onToggle={() => setOpenId(openId === p.id ? null : p.id)}
            maxChance={maxChance}
          />
        ))}
      </ol>
      <details className="group mx-3 mt-4 rounded-2xl bg-gray-100 text-sm text-muted min-[601px]:mx-0">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 font-medium text-ink [&::-webkit-details-marker]:hidden">
          How the odds work
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            className="h-4 w-4 shrink-0 text-muted transition-transform group-open:rotate-180"
          >
            <path
              d="M5 8l5 5 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </summary>
        <div className="space-y-2 px-4 pb-4">
          <p>
            We play out the rest of the season{" "}
            {data.simulations.toLocaleString()} times and count how often you
            finish first.
          </p>
          <p>
            Each game is a weighted coin flip based on the betting line. A
            7-point favorite wins about two thirds of the time, a bit less in a
            high-scoring game.
          </p>
          <p>
            &ldquo;Out&rdquo; means even a perfect finish can&apos;t catch the
            leader.
          </p>
        </div>
      </details>
    </div>
  );
};

export default OddsBoard;
