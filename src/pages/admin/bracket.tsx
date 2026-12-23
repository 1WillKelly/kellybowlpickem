import { type NextPage } from "next";
import React, { useEffect, useMemo, useState } from "react";
import AdminLayout from "components/layouts/AdminLayout";
import TeamLogo from "components/TeamLogo";
import { formatDeadlinePT, formatTime } from "components/date-time";
import { trpc, type RouterOutputs } from "utils/trpc";
import { BRACKET } from "utils/bracket";
import {
  CHAMPIONSHIP_POINT_VALUE,
  DEFAULT_SEMIFINAL_POINTS,
  quarterfinalDefaults,
} from "server/constants/point-constants";

type TeamOption = RouterOutputs["adminBracket"]["teamOptions"]["teams"][number];

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

/** "2026-12-19T17:00" in the browser's time zone, for datetime-local inputs. */
const toLocalInput = (date: Date) => {
  const d = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return d.toISOString().slice(0, 16);
};

const Card: React.FC<
  React.PropsWithChildren<{ title: string; description?: React.ReactNode }>
> = ({ title, description, children }) => (
  <section className="rounded-xl border border-line bg-white p-4 shadow-card sm:p-5">
    <h2 className="text-lg font-semibold">{title}</h2>
    {description && <p className="mt-1 text-sm text-muted">{description}</p>}
    <div className="mt-4">{children}</div>
  </section>
);

const SeedsEditor: React.FC = () => {
  const utils = trpc.useContext();
  const { data: state } = trpc.adminBracket.state.useQuery();
  const { data: options, isLoading: optionsLoading } =
    trpc.adminBracket.teamOptions.useQuery(undefined, {
      staleTime: 5 * 60 * 1000,
    });
  const [draft, setDraft] = useState<Record<number, string>>({});
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<string>();

  // Start from the saved seeds.
  useEffect(() => {
    if (state && !dirty) {
      setDraft(Object.fromEntries(state.seeds.map((t) => [t.seed, t.apiId])));
    }
  }, [state, dirty]);

  const teamsByApiId = useMemo(
    () => new Map((options?.teams ?? []).map((t) => [t.apiId, t])),
    [options]
  );
  const counts = Object.values(draft).reduce<Record<string, number>>(
    (acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }),
    {}
  );
  const filled = SEEDS.filter((s) => draft[s]).length;
  const hasDupes = Object.values(counts).some((c) => c > 1);
  const started = state?.participation.startedBrackets ?? 0;

  const save = trpc.adminBracket.saveSeeds.useMutation({
    onSuccess: ({ clearedPicks }) => {
      setDirty(false);
      setMessage(
        clearedPicks
          ? `Seeds saved. ${clearedPicks} bracket picks that no longer fit were cleared.`
          : "Seeds saved. The bracket is open for picks."
      );
      utils.adminBracket.state.invalidate();
    },
    onError: (e) => setMessage(e.message),
  });

  const onSave = () => {
    if (
      started > 0 &&
      !window.confirm(
        `${started} people have started their brackets. Picks involving teams you've swapped out will be cleared. Save anyway?`
      )
    ) {
      return;
    }
    const seeds = SEEDS.map((seed) => {
      const team = teamsByApiId.get(draft[seed] ?? "") as TeamOption;
      return {
        seed,
        apiId: team.apiId,
        name: team.name,
        logo: team.logo,
        conference: team.conference,
      };
    });
    save.mutate({ seeds });
  };

  const teamFor = (seed: number) => teamsByApiId.get(draft[seed] ?? "");

  return (
    <Card
      title="Playoff seeds"
      description="Enter the 12 College Football Playoff seeds. The bracket opens on everyone's picks page as soon as these are saved."
    >
      {options?.cfbdError && (
        <p className="mb-3 rounded-lg border border-brand/40 bg-brand/5 px-3 py-2 text-sm">
          Couldn&apos;t load the full FBS team list from CollegeFootballData (
          {options.cfbdError}). Showing teams already in the database.
        </p>
      )}
      <div className="grid gap-x-6 gap-y-2 md:grid-cols-2">
        {SEEDS.map((seed) => {
          const team = teamFor(seed);
          const dupe = draft[seed] && (counts[draft[seed] ?? ""] ?? 0) > 1;
          return (
            <label
              key={seed}
              className="flex items-center gap-3 rounded-lg px-1 py-1"
            >
              <span className="w-8 shrink-0 rounded-md bg-header-bg py-1 text-center text-sm font-semibold text-muted ring-1 ring-line">
                {seed}
              </span>
              <span className="w-7 shrink-0">
                {team && <TeamLogo team={team} size={26} />}
              </span>
              <select
                aria-label={`Seed ${seed}`}
                className={`min-w-0 flex-1 rounded-lg border bg-white px-2 py-2 text-sm ${
                  dupe ? "border-incorrect" : "border-line"
                }`}
                disabled={optionsLoading}
                value={draft[seed] ?? ""}
                onChange={(e) => {
                  setDraft((d) => ({ ...d, [seed]: e.target.value }));
                  setDirty(true);
                  setMessage(undefined);
                }}
              >
                <option value="">
                  {optionsLoading ? "Loading teams..." : "Choose a team..."}
                </option>
                {options?.teams.map((t) => (
                  <option key={t.apiId} value={t.apiId}>
                    {t.name}
                    {t.conference ? ` (${t.conference})` : ""}
                  </option>
                ))}
              </select>
            </label>
          );
        })}
      </div>

      {filled > 0 && (
        <div className="mt-4 rounded-lg bg-header-bg p-3 text-sm ring-1 ring-line">
          <p className="mb-1 font-medium">First round matchups</p>
          <ul className="grid gap-1 sm:grid-cols-2">
            {BRACKET.filter((b) => b.round === "first-round").map((b) => {
              const [a, c] = b.sources.map((s) =>
                "seed" in s ? s.seed : 0
              ) as [number, number];
              return (
                <li key={b.slot} className="text-muted">
                  #{a} {teamFor(a)?.name ?? "TBD"} vs #{c}{" "}
                  {teamFor(c)?.name ?? "TBD"}
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-muted">
            Byes: #1 {teamFor(1)?.name ?? "TBD"}, #2 {teamFor(2)?.name ?? "TBD"}
            , #3 {teamFor(3)?.name ?? "TBD"}, #4 {teamFor(4)?.name ?? "TBD"}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onSave}
          disabled={filled < 12 || hasDupes || save.isLoading || !dirty}
          className="rounded-lg bg-primary px-4 py-2 font-medium text-white disabled:opacity-40"
        >
          {save.isLoading ? "Saving..." : "Save seeds"}
        </button>
        <span className="text-sm text-muted">
          {hasDupes
            ? "Each team can only be seeded once."
            : filled < 12
            ? `${12 - filled} seeds left to fill.`
            : dirty
            ? "Unsaved changes."
            : state?.ready
            ? "Saved."
            : ""}
        </span>
        {message && <span className="text-sm text-ink">{message}</span>}
      </div>
    </Card>
  );
};

const LATE_ENTRY_PRESETS = [0, 5, 24];
const HOUR_MS = 60 * 60 * 1000;

const LockEditor: React.FC = () => {
  const utils = trpc.useContext();
  const { data: state } = trpc.adminBracket.state.useQuery();
  const [value, setValue] = useState("");
  const [hoursInput, setHoursInput] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);
  const invalidate = () => {
    utils.adminBracket.state.invalidate();
    utils.entry.status.invalidate();
  };
  const setLock = trpc.adminBracket.setLockTime.useMutation({
    onSuccess: invalidate,
  });
  const saveHours = trpc.adminBracket.setLateEntryHours.useMutation({
    onSuccess: () => {
      invalidate();
      setHoursInput(null);
      setJustSaved(true);
    },
  });

  useEffect(() => {
    if (state?.explicitLockAt) setValue(toLocalInput(state.explicitLockAt));
  }, [state?.explicitLockAt]);

  useEffect(() => {
    if (!justSaved) return;
    const t = setTimeout(() => setJustSaved(false), 3000);
    return () => clearTimeout(t);
  }, [justSaved]);

  if (!state) return null;

  const now = new Date();
  const deadline = state.baseDeadline ? new Date(state.baseDeadline) : null;
  const closesAt = state.deadline ? new Date(state.deadline) : null;
  const savedHours = state.lateEntryHours;
  const draft = hoursInput ?? String(savedHours);
  const hours = Number(draft);
  const hoursValid =
    draft.trim() !== "" &&
    Number.isInteger(hours) &&
    hours >= 0 &&
    hours <= 168;
  const hoursDirty = hoursValid && hours !== savedHours;
  const draftClosesAt =
    deadline && hoursValid
      ? new Date(deadline.getTime() + hours * HOUR_MS)
      : null;
  const wouldReopen =
    hoursDirty &&
    state.deadlineLocked &&
    draftClosesAt !== null &&
    draftClosesAt > now;
  const inLateWindow =
    savedHours > 0 &&
    !state.deadlineLocked &&
    deadline !== null &&
    now >= deadline;
  const gameBeforeDeadline =
    deadline && state.firstGame && state.firstGame.startDate < deadline
      ? state.firstGame
      : null;
  const isPreset = LATE_ENTRY_PRESETS.includes(hours) && hoursValid;

  const onSaveHours = () => {
    if (
      wouldReopen &&
      draftClosesAt &&
      !window.confirm(
        `This reopens picks until ${formatDeadlinePT(
          draftClosesAt
        )}. Everyone's picks are already public. Continue?`
      )
    ) {
      return;
    }
    saveHours.mutate({ hours });
  };

  return (
    <Card
      title="Picks deadline"
      description="Picks close at this deadline, usually the first kickoff, and everyone's picks go public then. Every bowl pick and the whole bracket lock at the same time."
    >
      <div className="text-sm">
        {closesAt && deadline ? (
          <p className="text-base">
            {state.deadlineLocked ? "Picks closed" : "Picks close"}{" "}
            <strong>{formatDeadlinePT(closesAt)}</strong>
            {state.deadlineLocked && (
              <span className="ml-2 rounded-full bg-incorrect/10 px-2 py-0.5 text-xs font-semibold text-incorrect">
                Closed
              </span>
            )}
            {inLateWindow && (
              <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
                Late entry open
              </span>
            )}
          </p>
        ) : (
          <p className="text-incorrect">
            No deadline yet. Set one here so picks can&apos;t change once games
            start.
          </p>
        )}
        {deadline && (
          <p className="mt-1 text-muted">
            Deadline {formatDeadlinePT(deadline)} (
            {state.deadlineSource === "admin"
              ? "set here"
              : state.deadlineSource === "season-config"
              ? "season default"
              : "first game's kickoff"}
            )
            {savedHours > 0 &&
              ` + ${savedHours} ${
                savedHours === 1 ? "hour" : "hours"
              } of late entry`}
          </p>
        )}
        {gameBeforeDeadline && (
          <p className="mt-2 rounded-lg border border-incorrect/30 bg-incorrect/5 px-3 py-2 text-incorrect">
            ⚠️ {gameBeforeDeadline.name ?? "A game"} kicks off{" "}
            {formatDeadlinePT(gameBeforeDeadline.startDate)}, before the
            deadline. If it isn&apos;t part of the pool, delete it on the Games
            page. Otherwise move the deadline earlier. Until then that game
            locks at its own kickoff.
          </p>
        )}
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <div className="text-sm font-semibold">Deadline</div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <input
            type="datetime-local"
            aria-label="New deadline (your local time)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            className="min-h-[44px] rounded-lg border border-line px-3 py-2 text-sm"
          />
          <button
            type="button"
            disabled={!value || setLock.isLoading}
            onClick={() => setLock.mutate({ lockAt: new Date(value) })}
            className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            Change deadline
          </button>
          {state.explicitLockAt && (
            <button
              type="button"
              onClick={() => {
                setValue("");
                setLock.mutate({ lockAt: null });
              }}
              className="min-h-[44px] rounded-lg border border-line px-4 py-2 text-sm"
            >
              Use season default
            </button>
          )}
        </div>
        <p className="mt-2 text-xs text-muted">
          Enter the time in your own time zone. Players always see it in Pacific
          time.
        </p>
      </div>

      <div className="mt-4 border-t border-line pt-4">
        <div className="text-sm font-semibold">Late entry</div>
        <p className="mt-1 text-sm text-muted">
          Let latecomers keep entering picks for a while after the deadline.
          Games that have already started stay locked, so they get no credit for
          those.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {LATE_ENTRY_PRESETS.map((h) => {
            const selected = hoursValid && hours === h;
            return (
              <button
                key={h}
                type="button"
                onClick={() => setHoursInput(String(h))}
                aria-pressed={selected}
                className={`min-h-[44px] rounded-full border px-4 py-2 text-sm ${
                  selected
                    ? "border-primary bg-primary/10 font-semibold text-primary"
                    : "border-line"
                }`}
              >
                {h === 0 ? "None" : `${h} hours`}
              </button>
            );
          })}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="number"
              min={0}
              max={168}
              step={1}
              inputMode="numeric"
              aria-label="Custom late entry hours"
              placeholder="Custom"
              value={isPreset ? "" : draft}
              onChange={(e) => setHoursInput(e.target.value)}
              className="min-h-[44px] w-24 rounded-lg border border-line px-3 py-2 text-sm"
            />
            <span className="text-muted">hours</span>
          </label>
        </div>

        <div className="mt-3 text-sm">
          {!hoursValid ? (
            <p className="text-incorrect">
              Enter a whole number from 0 to 168.
            </p>
          ) : !draftClosesAt ? (
            <p className="text-muted">
              Set a deadline to see when picks close.
            </p>
          ) : wouldReopen ? (
            <p className="rounded-lg border border-incorrect/30 bg-incorrect/5 px-3 py-2 text-incorrect">
              ⚠️ Saving reopens picks until {formatDeadlinePT(draftClosesAt)}.
              Everyone&apos;s picks are already public.
            </p>
          ) : (
            <p>
              {draftClosesAt <= now ? "Picks closed" : "Picks close"}{" "}
              <strong>{formatDeadlinePT(draftClosesAt)}</strong>
              {hours > 0 &&
                `, ${hours} ${
                  hours === 1 ? "hour" : "hours"
                } after the deadline`}
              .
            </p>
          )}
        </div>

        <div className="mt-3 flex items-center gap-3">
          <button
            type="button"
            disabled={!hoursDirty || saveHours.isLoading}
            onClick={onSaveHours}
            className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            {saveHours.isLoading ? "Saving…" : "Save late entry"}
          </button>
          {hoursDirty && (
            <span className="text-sm font-medium text-brand">
              Unsaved change
            </span>
          )}
          {justSaved && !hoursDirty && (
            <span className="text-sm text-correct">Saved</span>
          )}
        </div>
        {saveHours.error && (
          <p className="mt-2 text-sm text-incorrect">
            {saveHours.error.message}
          </p>
        )}
      </div>
    </Card>
  );
};

type QfDraft = { byeSeed: number; bye: string; challenger: string };

const RoundPointsEditor: React.FC = () => {
  const utils = trpc.useContext();
  const { data: state } = trpc.adminBracket.state.useQuery();
  const [qfs, setQfs] = useState<QfDraft[]>([]);
  const [sf, setSf] = useState("");
  const [message, setMessage] = useState<string>();
  const save = trpc.adminBracket.setRoundPoints.useMutation({
    onSuccess: ({ gamesUpdated }) => {
      setMessage(
        gamesUpdated
          ? `Saved. Updated ${gamesUpdated} playoff game${
              gamesUpdated === 1 ? "" : "s"
            } already loaded.`
          : "Saved."
      );
      utils.adminBracket.state.invalidate();
    },
    onError: (e) => setMessage(e.message),
  });

  useEffect(() => {
    if (state) {
      setQfs(
        [...state.roundPoints.quarterfinals]
          .sort((a, b) => a.byeSeed - b.byeSeed)
          .map((q) => ({
            byeSeed: q.byeSeed,
            bye: String(q.bye),
            challenger: String(q.challenger),
          }))
      );
      setSf(String(state.roundPoints.semifinal));
    }
  }, [state]);

  if (!state) return null;
  const seedName = (seed: number) =>
    state.seeds.find((t) => t.seed === seed)?.name ?? `${seed} seed`;
  // The first-round game feeding each quarterfinal: 1 plays 8/9, and so on.
  const challengerSeeds = (byeSeed: number) => {
    const qf = BRACKET.find(
      (d) =>
        d.round === "quarterfinal" &&
        "seed" in d.sources[0] &&
        d.sources[0].seed === byeSeed
    );
    const fr =
      qf && "winnerOf" in qf.sources[1] ? qf.sources[1].winnerOf : null;
    const frDef = BRACKET.find((d) => d.slot === fr);
    return (frDef?.sources ?? []).flatMap((src) =>
      "seed" in src ? [src.seed] : []
    );
  };

  const toNum = (v: string) => (v.trim() === "" ? NaN : Number(v));
  const sfNum = toNum(sf);
  const parsed = qfs.map((q) => ({
    byeSeed: q.byeSeed,
    bye: toNum(q.bye),
    challenger: toNum(q.challenger),
  }));
  const valid =
    Number.isFinite(sfNum) &&
    sfNum >= 0 &&
    parsed.length === 4 &&
    parsed.every(
      (q) =>
        Number.isFinite(q.bye) &&
        Number.isFinite(q.challenger) &&
        q.bye >= 0 &&
        q.challenger >= 0
    );
  const changed =
    sfNum !== state.roundPoints.semifinal ||
    parsed.some((q) => {
      const saved = state.roundPoints.quarterfinals.find(
        (x) => x.byeSeed === q.byeSeed
      );
      return !saved || q.bye !== saved.bye || q.challenger !== saved.challenger;
    });

  const input = (
    value: string,
    onChange: (v: string) => void,
    label: string
  ) => (
    <input
      type="number"
      inputMode="decimal"
      min={0}
      step={0.5}
      aria-label={label}
      value={value}
      onChange={(e) => {
        onChange(e.target.value);
        setMessage(undefined);
      }}
      className="w-20 rounded-lg border border-line px-2.5 py-2 text-right tabular-nums"
    />
  );
  const setQf = (i: number, key: "bye" | "challenger", v: string) =>
    setQfs((all) => all.map((q, j) => (j === i ? { ...q, [key]: v } : q)));
  const useDefaults = () => {
    setQfs((all) =>
      all.map((q) => {
        const d = quarterfinalDefaults(q.byeSeed);
        return { ...q, bye: String(d.bye), challenger: String(d.challenger) };
      })
    );
    setSf(String(DEFAULT_SEMIFINAL_POINTS));
    setMessage(undefined);
  };

  return (
    <Card
      title="Playoff points"
      description="Points for each correct bracket pick. Players see these on the bracket before they pick."
    >
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted">First round</dt>
        <dd>Set on each game on the Games page (by seeding)</dd>
        <dt className="text-muted">Champion</dt>
        <dd>{CHAMPIONSHIP_POINT_VALUE} pts</dd>
      </dl>

      <h3 className="mt-5 text-sm font-semibold">Quarterfinals</h3>
      <p className="text-sm text-muted">
        Points for picking each side to win. The team with the bye usually gets
        fewer.
      </p>
      <div className="mt-2 grid gap-2 min-[601px]:grid-cols-2">
        {qfs.map((q, i) => {
          const [a, b] = challengerSeeds(q.byeSeed);
          return (
            <div
              key={q.byeSeed}
              className="rounded-xl border border-line p-3 text-sm"
            >
              <div className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">
                {q.byeSeed} seed&apos;s quarterfinal
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  <span className="text-muted">{q.byeSeed}</span>{" "}
                  {seedName(q.byeSeed)}{" "}
                  <span className="text-muted">(bye)</span>
                </span>
                {input(
                  q.bye,
                  (v) => setQf(i, "bye", v),
                  `${seedName(q.byeSeed)} points`
                )}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <span className="min-w-0 truncate">
                  {a && b ? (
                    <>
                      {seedName(a)} / {seedName(b)}{" "}
                      <span className="text-muted">winner</span>
                    </>
                  ) : (
                    "First-round winner"
                  )}
                </span>
                {input(
                  q.challenger,
                  (v) => setQf(i, "challenger", v),
                  `First-round winner points vs ${seedName(q.byeSeed)}`
                )}
              </div>
            </div>
          );
        })}
      </div>

      <h3 className="mt-5 text-sm font-semibold">Semifinals</h3>
      <label className="mt-1 flex items-center gap-2 text-sm">
        {input(sf, setSf, "Semifinal points")}
        <span className="text-muted">pts per correct pick, either team</span>
      </label>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          disabled={!valid || !changed || save.isLoading}
          onClick={() =>
            save.mutate({
              quarterfinals: parsed,
              semifinal: sfNum,
            })
          }
          className="min-h-[44px] rounded-lg bg-primary px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
        >
          {save.isLoading ? "Saving..." : "Save points"}
        </button>
        <button
          type="button"
          onClick={useDefaults}
          className="min-h-[44px] rounded-lg px-3 py-2 text-sm font-medium text-primary"
        >
          Use defaults
        </button>
        {message ? (
          <span className="text-sm text-muted">{message}</span>
        ) : (
          !state.roundPointsCustom && (
            <span className="text-sm text-muted">
              Using the defaults. Change them any time before the games are
              played.
            </span>
          )
        )}
      </div>
    </Card>
  );
};

const PlayoffGames: React.FC = () => {
  const utils = trpc.useContext();
  const { data: state } = trpc.adminBracket.state.useQuery();
  const [message, setMessage] = useState<string>();
  const sync = trpc.adminBracket.syncPlayoffPicks.useMutation({
    onSuccess: (r) => {
      setMessage(
        "skipped" in r && r.skipped
          ? "Nothing copied yet: brackets copy onto games after the deadline."
          : `Copied ${
              r.created + r.championshipCreated
            } picks onto playoff games.`
      );
      utils.adminBracket.state.invalidate();
    },
    onError: (e) => setMessage(e.message),
  });

  if (!state) return null;
  const unmapped = state.playoffGames.filter((g) => !g.slot);

  return (
    <Card
      title="Playoff games"
      description="Real playoff games synced from CollegeFootballData. After the deadline, each person's bracket picks are copied onto these games and scored like any other pick (this also runs automatically every hour)."
    >
      {state.playoffGames.length === 0 ? (
        <p className="text-sm text-muted">
          No playoff games loaded yet. They appear here after Sync Games.
        </p>
      ) : (
        <ul className="divide-y divide-line rounded-lg ring-1 ring-line">
          {state.playoffGames.map((g) => (
            <li
              key={g.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
            >
              <div className="min-w-0">
                <div className="font-medium">{g.name}</div>
                <div className="text-xs text-muted">
                  {g.teams} · {formatTime(g.startDate)}
                </div>
              </div>
              {g.slot ? (
                <span className="rounded-full bg-correct/10 px-2 py-0.5 text-xs font-medium text-correct">
                  {g.slotLabel}
                </span>
              ) : (
                <span className="rounded-full bg-brand/10 px-2 py-0.5 text-xs font-medium text-brand">
                  Not matched: seed these teams
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {unmapped.length > 0 && (
        <p className="mt-2 text-sm text-brand">
          {unmapped.length} playoff game
          {unmapped.length === 1 ? " isn't" : "s aren't"} matched to the
          bracket. Check the seeds above use the same teams.
        </p>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => sync.mutate()}
          disabled={sync.isLoading}
          className="rounded-lg border border-line px-4 py-2 text-sm font-medium"
        >
          {sync.isLoading ? "Copying..." : "Copy bracket picks to games now"}
        </button>
        {message && <span className="text-sm text-ink">{message}</span>}
      </div>
    </Card>
  );
};

const AdminBracketPage: NextPage = () => {
  const { data: state } = trpc.adminBracket.state.useQuery();
  const p = state?.participation;

  return (
    <AdminLayout>
      <div className="mx-auto max-w-4xl pb-16">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h1 className="text-2xl font-semibold">Playoff bracket</h1>
            <p className="text-sm text-muted">
              {state?.season.displayName} · Everyone picks every playoff round
              up front. Brackets lock with every other pick at the deadline.
            </p>
          </div>
          {p && (
            <div className="flex gap-4 text-sm">
              <div>
                <div className="text-xl font-semibold">
                  {p.completeBrackets}
                  <span className="text-sm font-normal text-muted">
                    /{p.participants}
                  </span>
                </div>
                <div className="text-xs text-muted">complete brackets</div>
              </div>
              <div>
                <div className="text-xl font-semibold">{p.champions}</div>
                <div className="text-xs text-muted">champion picks</div>
              </div>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <SeedsEditor />
          <LockEditor />
          <RoundPointsEditor />
          <PlayoffGames />
        </div>
      </div>
    </AdminLayout>
  );
};

export default AdminBracketPage;
