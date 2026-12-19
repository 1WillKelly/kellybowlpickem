import React, { useEffect, useMemo, useRef, useState } from "react";
import { type RouterOutputs } from "utils/trpc";

type Data = RouterOutputs["extras"]["replay"];
type Person = Data["people"][number];

// Colors for followed players. "You" always gets the first.
const FOCUS_COLORS = ["#3719e6", "#de8302", "#099243", "#d01d12", "#8b2fc9"];
const MS_PER_GAME = { "1x": 1100, "2x": 500 } as const;

const fmtPts = (n: number) =>
  Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");

/** Rank at a fractional step, so names glide between games. */
const rankAt = (p: Person, t: number): number => {
  const i = Math.floor(t);
  const a = p.ranks[i] ?? p.ranks[p.ranks.length - 1] ?? 1;
  const b = p.ranks[i + 1] ?? a;
  const f = t - i;
  // Ease so swaps feel like overtakes, not linear slides.
  const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
  return a + (b - a) * e;
};

/** Plays the replay: a frame number that runs from 0 to the last game. */
const usePlayback = (steps: number) => {
  const [t, setT] = useState(Math.max(0, steps - 1));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<keyof typeof MS_PER_GAME>("1x");
  const last = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = (now: number) => {
      const dt = last.current === null ? 0 : now - last.current;
      last.current = now;
      setT((prev) => {
        const next = prev + dt / MS_PER_GAME[speed];
        if (next >= steps - 1) {
          setPlaying(false);
          return steps - 1;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      last.current = null;
    };
  }, [playing, speed, steps]);

  const play = () => {
    if (t >= steps - 1) setT(0);
    setPlaying(true);
  };
  return { t, setT, playing, setPlaying, play, speed, setSpeed };
};

// --- bump chart (wide screens) -------------------------------------------

const ROW_H = 22;
const PAD = { top: 12, right: 150, bottom: 28, left: 34 };

const BumpChart: React.FC<{
  people: Person[];
  steps: number;
  t: number;
  focus: Map<string, string>;
  onToggle: (id: string) => void;
  gameNames: string[];
}> = ({ people, steps, t, focus, onToggle, gameNames }) => {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(900);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      if (e) setWidth(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = people.length;
  const plotW = Math.max((steps - 1) * 16, width - PAD.left - PAD.right);
  const totalW = plotW + PAD.left + PAD.right;
  const h = PAD.top + Math.max(n - 1, 1) * ROW_H + PAD.bottom + 12;
  const x = (i: number) =>
    PAD.left + (steps > 1 ? (i / (steps - 1)) * plotW : plotW / 2);
  const y = (rank: number) => PAD.top + (rank - 1) * ROW_H;

  const pathFor = (p: Person) => {
    const pts: string[] = [];
    const whole = Math.floor(t);
    for (let i = 0; i <= whole && i < steps; i++) {
      pts.push(`${x(i).toFixed(1)},${y(p.ranks[i] ?? 1).toFixed(1)}`);
    }
    if (t > whole && whole + 1 < steps) {
      pts.push(`${x(t).toFixed(1)},${y(rankAt(p, t)).toFixed(1)}`);
    }
    return pts.join(" ");
  };

  // Draw followed players last so they sit on top.
  const ordered = [...people].sort(
    (a, b) => Number(focus.has(a.id)) - Number(focus.has(b.id))
  );
  const anyFocus = focus.size > 0;

  // Name labels: tied players share a row, so nudge labels apart (followed
  // players keep their spot first).
  const LABEL_GAP = 13;
  const labelY = new Map<string, number>();
  const heads = people
    .map((p) => ({ id: p.id, y: y(rankAt(p, t)), focused: focus.has(p.id) }))
    .sort((a, b) => a.y - b.y || Number(b.focused) - Number(a.focused));
  let lastY = -Infinity;
  for (const head of heads) {
    const ly = Math.max(head.y, lastY + LABEL_GAP);
    labelY.set(head.id, ly);
    lastY = ly;
  }

  return (
    <div ref={wrap} className="overflow-x-auto">
      <svg
        width={totalW}
        height={h}
        role="img"
        aria-label="Each player's rank after every game"
        className="block"
      >
        {/* rank guides */}
        {Array.from({ length: n }, (_, i) => (
          <g key={i}>
            <text
              x={PAD.left - 12}
              y={y(i + 1)}
              dy="0.35em"
              textAnchor="end"
              className="fill-muted"
              fontSize={11}
            >
              {i + 1}
            </text>
          </g>
        ))}
        {/* game ticks */}
        {Array.from({ length: steps }, (_, i) => (
          <g key={i}>
            <line
              x1={x(i)}
              x2={x(i)}
              y1={PAD.top - 6}
              y2={h - PAD.bottom + 4}
              stroke={i <= t ? "#eef1f3" : "#f6f8f9"}
            />
            {(steps <= 24 || i % Math.ceil(steps / 24) === 0) && (
              <text
                x={x(i)}
                y={h - 8}
                textAnchor="middle"
                fontSize={10}
                className="fill-muted"
              >
                <title>{gameNames[i]}</title>
                {i + 1}
              </text>
            )}
          </g>
        ))}
        {ordered.map((p) => {
          const color = focus.get(p.id);
          const r = rankAt(p, t);
          const pts = p.points[Math.round(t)] ?? 0;
          return (
            <g
              key={p.id}
              onClick={() => onToggle(p.id)}
              className="cursor-pointer"
            >
              <polyline
                points={pathFor(p)}
                fill="none"
                stroke={color ?? (anyFocus ? "#dfe4e6" : "#b9c0c6")}
                strokeWidth={color ? 3 : 1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle
                cx={x(t)}
                cy={y(r)}
                r={color ? 4.5 : 3}
                fill={color ?? (anyFocus ? "#c9d0d5" : "#9aa2a9")}
              />
              <text
                x={x(t) + 9}
                y={labelY.get(p.id) ?? y(r)}
                dy="0.35em"
                fontSize={color ? 12.5 : 11.5}
                fontWeight={color ? 600 : 400}
                fill={color ?? (anyFocus ? "#a7aeb4" : "#64676d")}
              >
                {p.name}
                {color && (
                  <tspan fill="#64676d" fontWeight={400}>
                    {" "}
                    {fmtPts(pts)}
                  </tspan>
                )}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};

// --- race list (phones) --------------------------------------------------

const RACE_ROW = 36;

/**
 * A bar chart race: one bar per person, as long as their points, re-sorted
 * after every game so bars overtake each other. Only followed players get a
 * color; everyone else is gray, so 50 people stay readable.
 */
const RaceList: React.FC<{
  people: Person[];
  step: number;
  focus: Map<string, string>;
  onToggle: (id: string) => void;
}> = ({ people, step, focus, onToggle }) => {
  const order = [...people].sort(
    (a, b) =>
      (a.ranks[step] ?? 0) - (b.ranks[step] ?? 0) ||
      a.name.localeCompare(b.name)
  );
  const position = new Map(order.map((p, i) => [p.id, i]));
  const top = Math.max(1, ...people.map((p) => p.points[step] ?? 0));
  return (
    <div
      className="relative bg-white"
      style={{ height: people.length * RACE_ROW }}
    >
      {people.map((p) => {
        const idx = position.get(p.id) ?? 0;
        const rank = p.ranks[step] ?? 0;
        const prev = step > 0 ? p.ranks[step - 1] ?? rank : rank;
        const moved = prev - rank;
        const color = focus.get(p.id);
        const pts = p.points[step] ?? 0;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onToggle(p.id)}
            aria-label={`${p.name}, rank ${rank}, ${fmtPts(pts)} points`}
            className="absolute inset-x-0 flex items-center gap-2 px-3 text-left transition-transform duration-500 ease-out min-[601px]:px-1"
            style={{
              height: RACE_ROW,
              transform: `translateY(${idx * RACE_ROW}px)`,
              zIndex: color ? 2 : 1,
            }}
          >
            <span className="w-6 shrink-0 text-right text-xs font-medium tabular-nums text-brand">
              {rank}
            </span>
            <span className="relative h-7 min-w-0 flex-1">
              {/* the bar */}
              <span
                className="absolute inset-y-0 left-0 rounded-md transition-[width] duration-500 ease-out"
                style={{
                  width: `${Math.max(2, (pts / top) * 100)}%`,
                  backgroundColor: color ?? "#e9edf0",
                }}
              />
              {/* name on the bar, readable on color or gray */}
              <span
                className={`absolute inset-y-0 left-2 right-2 flex items-center truncate text-sm ${
                  color ? "font-semibold" : "text-ink"
                }`}
                style={{
                  color: color ? "#fff" : undefined,
                  textShadow: color ? "0 1px 2px rgb(0 0 0 / 25%)" : undefined,
                }}
              >
                <span className="truncate">{p.name}</span>
              </span>
            </span>
            <span className="w-9 shrink-0 text-right text-xs font-medium tabular-nums">
              {moved > 0 ? (
                <span className="text-correct">▲{moved}</span>
              ) : moved < 0 ? (
                <span className="text-incorrect">▼{-moved}</span>
              ) : null}
            </span>
            <span className="w-9 shrink-0 text-right text-sm tabular-nums text-ink">
              {fmtPts(pts)}
            </span>
          </button>
        );
      })}
    </div>
  );
};

// --- what happened, and awards ------------------------------------------

const moment = (people: Person[], step: number): string[] => {
  if (step <= 0) return [];
  const moves = people
    .map((p) => ({
      p,
      delta: (p.ranks[step - 1] ?? 0) - (p.ranks[step] ?? 0),
    }))
    .filter((m) => m.delta !== 0);
  const lines: string[] = [];
  const up = [...moves].sort((a, b) => b.delta - a.delta)[0];
  const down = [...moves].sort((a, b) => a.delta - b.delta)[0];
  const leaderNow = people.filter((p) => p.ranks[step] === 1);
  const leaderBefore = new Set(
    people.filter((p) => p.ranks[step - 1] === 1).map((p) => p.id)
  );
  if (leaderNow.length === 1 && !leaderBefore.has(leaderNow[0]?.id ?? "")) {
    lines.push(`👑 ${leaderNow[0]?.name} takes the lead`);
  }
  if (up && up.delta >= 2) lines.push(`🚀 ${up.p.name} climbs ${up.delta}`);
  if (down && down.delta <= -2)
    lines.push(`🪂 ${down.p.name} drops ${-down.delta}`);
  return lines;
};

const awards = (people: Person[]) => {
  const last = (p: Person) => p.ranks[p.ranks.length - 1] ?? 0;
  const best = <T,>(xs: T[], score: (x: T) => number) =>
    xs.reduce<{ x: T; s: number } | null>((acc, x) => {
      const s = score(x);
      return !acc || s > acc.s ? { x, s } : acc;
    }, null);
  const plummet = best(people, (p) =>
    p.ranks.reduce(
      (m, r, i) => (i ? Math.max(m, r - (p.ranks[i - 1] ?? r)) : m),
      0
    )
  );
  const comeback = best(people, (p) => Math.max(0, ...p.ranks) - last(p));
  const throne = best(people, (p) => p.ranks.filter((r) => r === 1).length);
  const coaster = best(people, (p) =>
    p.ranks.reduce(
      (m, r, i) => (i ? m + Math.abs(r - (p.ranks[i - 1] ?? r)) : m),
      0
    )
  );
  return [
    plummet && plummet.s > 0
      ? {
          icon: "🪂",
          title: "Biggest Plummet",
          who: plummet.x.name,
          note: `fell ${plummet.s} spots in one game`,
        }
      : null,
    comeback && comeback.s > 0
      ? {
          icon: "🔥",
          title: "Comeback Kid",
          who: comeback.x.name,
          note: `climbed ${comeback.s} spots from their low`,
        }
      : null,
    throne && throne.s > 0
      ? {
          icon: "👑",
          title: "Most Time in First",
          who: throne.x.name,
          note: `led after ${throne.s} ${throne.s === 1 ? "game" : "games"}`,
        }
      : null,
    coaster && coaster.s > 0
      ? {
          icon: "🎢",
          title: "Rollercoaster",
          who: coaster.x.name,
          note: `${coaster.s} spots of movement`,
        }
      : null,
  ].filter(Boolean) as {
    icon: string;
    title: string;
    who: string;
    note: string;
  }[];
};

// --- the whole thing -----------------------------------------------------

const Replay: React.FC<{ data: Data }> = ({ data }) => {
  const steps = data.games.length;
  const { t, setT, playing, setPlaying, play, speed, setSpeed } =
    usePlayback(steps);
  const step = Math.min(steps - 1, Math.max(0, Math.round(t)));

  // The race (moving bars) is easiest to follow with a big pool; the line
  // chart is there for anyone who wants the whole picture.
  const [view, setView] = useState<"chart" | "race">("race");

  // Followed players: you, plus the final top 3 until you pick your own.
  const initialFocus = useMemo(() => {
    const ids: string[] = [];
    if (data.meId && data.people.some((p) => p.id === data.meId)) {
      ids.push(data.meId);
    }
    const final = [...data.people].sort(
      (a, b) =>
        (a.ranks[steps - 1] ?? 0) - (b.ranks[steps - 1] ?? 0) ||
        a.name.localeCompare(b.name)
    );
    for (const p of final) {
      if (ids.length >= 3) break;
      if (!ids.includes(p.id)) ids.push(p.id);
    }
    return ids;
  }, [data.meId, data.people, steps]);
  const [focusIds, setFocusIds] = useState<string[]>(initialFocus);
  const focus = useMemo(
    () =>
      new Map(
        focusIds.map((id, i) => [
          id,
          FOCUS_COLORS[i % FOCUS_COLORS.length] ?? "#3719e6",
        ])
      ),
    [focusIds]
  );
  const toggle = (id: string) =>
    setFocusIds((ids) =>
      ids.includes(id)
        ? ids.filter((x) => x !== id)
        : [...ids, id].slice(-FOCUS_COLORS.length)
    );

  if (steps === 0) {
    return (
      <p className="mx-3 rounded-xl border border-line bg-white p-6 text-center text-muted min-[601px]:mx-0">
        The replay starts once the first game is final.
      </p>
    );
  }

  const game = data.games[step];
  const notes = moment(data.people, step);
  const done = !playing && step === steps - 1;

  return (
    <div>
      {/* Controls */}
      <div className="mx-3 mb-3 rounded-xl border border-line bg-white p-3 shadow-card min-[601px]:mx-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => (playing ? setPlaying(false) : play())}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary text-lg text-white"
            aria-label={playing ? "Pause" : "Play the replay"}
          >
            {playing ? "❚❚" : "▶"}
          </button>
          <div className="min-w-0 flex-1">
            <div className="text-xs text-muted">
              Game {step + 1} of {steps}
            </div>
            <div className="truncate font-medium text-ink">{game?.name}</div>
            <div className="truncate text-xs text-muted">{game?.score}</div>
          </div>
          <button
            type="button"
            onClick={() => setSpeed(speed === "1x" ? "2x" : "1x")}
            className="min-h-[36px] shrink-0 rounded-full border border-line px-3 text-sm font-medium"
            aria-label={`Speed ${speed}`}
          >
            {speed}
          </button>
        </div>
        <input
          type="range"
          min={0}
          max={Math.max(0, steps - 1)}
          step={0.01}
          value={t}
          onChange={(e) => {
            setPlaying(false);
            setT(Number(e.target.value));
          }}
          aria-label="Scrub through the season"
          className="mt-3 w-full accent-primary"
        />
        <div className="mt-1 flex min-h-[20px] flex-wrap gap-x-4 gap-y-1 text-sm">
          {notes.map((n) => (
            <span key={n}>{n}</span>
          ))}
        </div>
      </div>

      {/* View switch + follow hint */}
      <div className="mx-3 mb-2 flex items-center justify-between gap-3 min-[601px]:mx-0">
        <div
          role="tablist"
          aria-label="Replay view"
          className="inline-flex rounded-full border border-line bg-white p-0.5 text-sm"
        >
          {(["race", "chart"] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`min-h-[32px] rounded-full px-3 font-medium ${
                view === v ? "bg-ink text-white" : "text-muted"
              }`}
            >
              {v === "chart" ? "Chart" : "Bars"}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">Tap a name to follow it</span>
      </div>

      <div className="min-[601px]:overflow-hidden min-[601px]:rounded-xl min-[601px]:border min-[601px]:border-line min-[601px]:bg-white min-[601px]:p-3 min-[601px]:shadow-card">
        {view === "chart" ? (
          <BumpChart
            people={data.people}
            steps={steps}
            t={t}
            focus={focus}
            onToggle={toggle}
            gameNames={data.games.map((g) => g.name)}
          />
        ) : (
          <RaceList
            people={data.people}
            step={step}
            focus={focus}
            onToggle={toggle}
          />
        )}
      </div>

      {done && steps > 1 && (
        <div className="mx-3 mt-4 grid gap-2 min-[601px]:mx-0 sm:grid-cols-2">
          {awards(data.people).map((a) => (
            <div
              key={a.title}
              className="flex items-center gap-3 rounded-xl border border-line bg-white p-3 shadow-card"
            >
              <span className="text-2xl" aria-hidden>
                {a.icon}
              </span>
              <span className="min-w-0">
                <span className="block text-xs font-semibold uppercase tracking-wide text-muted">
                  {a.title}
                </span>
                <span className="block truncate font-medium text-ink">
                  {a.who}
                </span>
                <span className="block text-xs text-muted">{a.note}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Replay;
