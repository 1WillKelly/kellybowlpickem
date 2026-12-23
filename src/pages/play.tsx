import { type NextPage } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

import HeadMetadata from "components/HeadMetadata";
import Nav from "components/navigation/Nav";
import Loading from "components/Loading";
import TeamLogo from "components/TeamLogo";
import LiveBadge from "components/LiveBadge";
import { formatDeadlinePT, formatTime } from "components/date-time";
import { CHAMPIONSHIP_POINT_VALUE } from "server/constants/point-constants";
import { trpc, type RouterOutputs } from "utils/trpc";
import { formatTeamSpread } from "utils/spread";
import {
  BRACKET,
  BRACKET_ROUNDS,
  BRACKET_SLOTS,
  type BracketPicks,
  type BracketSlot,
  type Seeds,
  prunePicks,
  slotLabel,
  slotTeams,
  sourceLabel,
} from "utils/bracket";

const TOKEN_KEY = "bowlpickem.entryToken";

type Entry = RouterOutputs["entry"]["myEntry"];
type EntryGame = Entry["games"][number];
type SaveState = "saving" | "saved" | "error";

/* ---------------------------------------------------------------- Sign in */

const EmailStep: React.FC<{
  onToken: (token: string) => void;
  initialEmail?: string;
}> = ({ onToken, initialEmail }) => {
  const [email, setEmail] = useState(initialEmail ?? "");
  const [name, setName] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const identify = trpc.entry.identify.useMutation();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string>();

  const submit = React.useCallback(
    async (emailToUse: string, nameToUse?: string) => {
      setPending(true);
      setError(undefined);
      try {
        const result = await identify.mutateAsync({
          email: emailToUse,
          name: nameToUse,
        });
        if (result.status === "needs-name") {
          setNeedsName(true);
        } else {
          onToken(result.token);
        }
      } catch (e) {
        setError(
          e instanceof Error ? e.message : "Something went wrong. Try again."
        );
      } finally {
        setPending(false);
      }
    },
    // mutateAsync is stable; onToken comes from the page
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [onToken]
  );

  // Links from the invite email carry ?email=..., so skip straight ahead.
  const autoSubmitted = React.useRef(false);
  useEffect(() => {
    if (initialEmail && !autoSubmitted.current) {
      autoSubmitted.current = true;
      submit(initialEmail);
    }
  }, [initialEmail, submit]);

  return (
    <form
      className="mx-auto mt-8 flex max-w-md flex-col space-y-4 rounded-xl border border-line bg-white p-6 shadow-card"
      onSubmit={(e) => {
        e.preventDefault();
        submit(email, needsName ? name : undefined);
      }}
    >
      <div>
        <h1 className="text-2xl font-semibold text-primary">
          Make your bowl picks
        </h1>
        <p className="mt-1 text-sm text-muted">
          No account or password. Just your email, so we can keep track of your
          picks.
        </p>
      </div>
      <label className="flex flex-col text-sm font-medium text-ink">
        Email
        <input
          type="email"
          required
          autoFocus
          autoComplete="email"
          inputMode="email"
          value={email}
          disabled={needsName}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 rounded-lg border border-line px-3 py-2.5 text-base font-normal"
          placeholder="you@example.com"
        />
      </label>
      {needsName && (
        <label className="flex flex-col text-sm font-medium text-ink">
          Looks like you&apos;re new. What name should we show on the standings?
          <input
            type="text"
            required
            autoFocus
            autoComplete="name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 rounded-lg border border-line px-3 py-2.5 text-base font-normal"
            placeholder="First and last name"
          />
        </label>
      )}
      {error && <p className="text-sm text-incorrect">{error}</p>}
      <button
        type="submit"
        disabled={pending}
        className="rounded-lg bg-primary py-2.5 font-medium text-white disabled:opacity-60"
      >
        {pending ? "One sec..." : needsName ? "Join the pool" : "Continue"}
      </button>
      {needsName && (
        <button
          type="button"
          className="text-sm text-muted underline"
          onClick={() => setNeedsName(false)}
        >
          Use a different email
        </button>
      )}
    </form>
  );
};

/* ------------------------------------------------------------ Pick cards */

// The names people actually use, short enough for a phone
const CONFERENCE_SHORT: Record<string, string> = {
  "American Athletic": "American",
  "Conference USA": "CUSA",
  "Mid-American": "MAC",
  "FBS Independents": "Independent",
};
const shortConference = (c: string) => CONFERENCE_SHORT[c] ?? c;

// One team per row, so names, spreads and points each have room on a
// small phone: [logo] Name (-7.5) / conference ............ 9.5 pts
const TeamButton: React.FC<{
  team: EntryGame["homeTeam"];
  points: number | null;
  /** Only the favorite's, e.g. "-7.5". */
  spread: string | null;
  /** Season record going in, e.g. "7-5". */
  record: string | null;
  selected: boolean;
  locked: boolean;
  result?: "won" | "lost";
  score?: number | null;
  onPick: () => void;
}> = ({
  team,
  points,
  spread,
  record,
  selected,
  locked,
  result,
  score,
  onPick,
}) => (
  <button
    type="button"
    disabled={locked}
    aria-pressed={selected}
    onClick={onPick}
    className={`flex min-h-[60px] w-full items-center gap-3 rounded-lg border-2 px-3 py-2 text-left transition-colors active:scale-[0.99] ${
      selected
        ? result === "lost"
          ? "border-incorrect/60 bg-incorrect/5"
          : result === "won"
          ? "border-correct bg-correct/5"
          : "border-primary bg-primary/5"
        : "border-line bg-white"
    } ${locked ? "cursor-default" : "hover:border-primary/40"} ${
      locked && !selected ? "opacity-60" : ""
    }`}
  >
    <TeamLogo team={team} size={32} />
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="font-semibold leading-tight">
        {team.name}
        {spread && (
          <span className="ml-1 font-normal text-muted">({spread})</span>
        )}
      </span>
      {(record || team.conference) && (
        <span className="mt-1 flex min-w-0 items-center gap-1 text-xs leading-none text-muted">
          {record && <span className="shrink-0">{record}</span>}
          {record && team.conference && (
            <span aria-hidden className="text-muted/40">
              ·
            </span>
          )}
          {team.conference && (
            <span className="truncate">{shortConference(team.conference)}</span>
          )}
        </span>
      )}
    </span>
    {score !== undefined && score !== null && (
      <span
        className={`text-lg tabular-nums ${
          result === "won" || result === undefined ? "font-bold" : "text-muted"
        }`}
      >
        {score}
      </span>
    )}
    <span
      className={`shrink-0 whitespace-nowrap text-right text-sm font-semibold tabular-nums ${
        selected ? "text-primary" : "text-primary/70"
      }`}
    >
      {points ?? "?"} pts
    </span>
  </button>
);

// No "Locked" label: once the deadline passes every pick is locked, so
// saying it on each card is just noise.
const SaveBadge: React.FC<{ state?: SaveState }> = ({ state }) => {
  if (state === "saving") {
    return <span className="text-xs text-muted/70">Saving...</span>;
  }
  if (state === "saved") {
    return <span className="text-xs font-medium text-correct">✓ Saved</span>;
  }
  if (state === "error") {
    return <span className="text-xs text-incorrect">Not saved</span>;
  }
  return null;
};

const GameCard: React.FC<{
  game: EntryGame;
  pickedTeamId?: string;
  saveState?: SaveState;
  onPick: (teamId: string) => void;
}> = ({ game, pickedTeamId, saveState, onPick }) => {
  const final =
    game.completed && game.homeScore !== null && game.awayScore !== null;
  const live =
    !final &&
    game.liveState === "in" &&
    game.homeScore !== null &&
    game.awayScore !== null;
  const showScores = final || live;
  const homeWon = final && (game.homeScore ?? 0) > (game.awayScore ?? 0);
  const resultFor = (teamId: string) =>
    !final
      ? undefined
      : (teamId === game.homeTeam.id) === homeWon
      ? "won"
      : "lost";

  return (
    <li
      id={`game-${game.id}`}
      className={`rounded-xl border bg-white p-3 shadow-card ${
        !pickedTeamId && !game.locked ? "border-brand/40" : "border-line"
      }`}
    >
      <div className="mb-2 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate font-semibold leading-tight">
            {game.name}
          </div>
          <div className="text-xs text-muted">
            {live ? (
              <LiveBadge detail={game.liveDetail} />
            ) : final ? (
              "Final"
            ) : (
              formatTime(game.startDate)
            )}
            {game.tvChannel && ` · ${game.tvChannel}`}
          </div>
        </div>
        <div className="shrink-0 pt-0.5">
          {!pickedTeamId && game.locked ? (
            <span className="text-xs text-muted/70">Missed</span>
          ) : !pickedTeamId && !game.locked && !saveState ? (
            <span className="text-xs font-medium text-brand">Needs pick</span>
          ) : showScores && !saveState ? null : (
            <SaveBadge state={saveState} />
          )}
        </div>
      </div>
      <div className="flex flex-col gap-2">
        {[
          {
            team: game.awayTeam,
            record: game.awayRecord,
            points: game.awayPointValue,
            score: game.awayScore,
            // Positive means the away team is favored.
            favoredBy: game.homeSpread === null ? null : game.homeSpread,
            spread: formatTeamSpread(game.homeSpread, false),
          },
          {
            team: game.homeTeam,
            record: game.homeRecord,
            points: game.homePointValue,
            score: game.homeScore,
            favoredBy: game.homeSpread === null ? null : -game.homeSpread,
            spread: formatTeamSpread(game.homeSpread, true),
          },
        ]
          // Favorite on top: by the spread, else by fewer points
          .sort((a, b) =>
            a.favoredBy !== null && b.favoredBy !== null
              ? b.favoredBy - a.favoredBy
              : a.points !== null && b.points !== null
              ? a.points - b.points
              : 0
          )
          .map(({ team, record, points, score, spread, favoredBy }) => (
            <TeamButton
              key={team.id}
              team={team}
              record={record}
              points={points}
              // Only the favorite's spread: the underdog's is the same number
              spread={favoredBy !== null && favoredBy > 0 ? spread : null}
              selected={pickedTeamId === team.id}
              locked={game.locked}
              result={resultFor(team.id)}
              score={showScores ? score : undefined}
              onPick={() => onPick(team.id)}
            />
          ))}
      </div>
    </li>
  );
};

/* ---------------------------------------------------------------- Bracket */

type Bracket = Entry["bracket"];
type SeededTeam = Bracket["seeds"][number];

const BracketTeamButton: React.FC<{
  team: SeededTeam;
  selected: boolean;
  locked: boolean;
  result?: "won" | "lost";
  eliminated: boolean;
  /** Points for picking this team in this game, once an admin sets them. */
  points?: number;
  onPick: () => void;
}> = ({ team, selected, locked, result, eliminated, points, onPick }) => (
  <button
    type="button"
    disabled={locked}
    aria-pressed={selected}
    onClick={onPick}
    className={`flex min-h-[52px] w-full items-center gap-2 rounded-lg border-2 px-2 py-1.5 text-left transition-colors active:scale-[0.98] ${
      selected
        ? result === "lost" || (locked && eliminated)
          ? "border-incorrect/60 bg-incorrect/5"
          : result === "won"
          ? "border-correct bg-correct/5"
          : "border-primary bg-primary/5"
        : "border-line bg-white"
    } ${locked ? "cursor-default" : "hover:border-primary/40"} ${
      locked && !selected ? "opacity-60" : ""
    }`}
  >
    <span className="w-6 shrink-0 text-center text-xs font-semibold text-muted">
      {team.seed}
    </span>
    <TeamLogo team={team} size={26} />
    <span
      className={`min-w-0 flex-1 text-sm font-medium leading-tight ${
        selected && eliminated ? "line-through decoration-incorrect/70" : ""
      }`}
    >
      {team.name}
    </span>
    {result === "won" && (
      <span className="text-xs font-semibold text-correct">W</span>
    )}
    {points !== undefined && (
      <span
        className={`shrink-0 whitespace-nowrap pr-1 text-right text-sm font-semibold tabular-nums ${
          selected ? "text-primary" : "text-primary/70"
        }`}
      >
        {points} pts
      </span>
    )}
  </button>
);

const BracketSlotCard: React.FC<{
  slot: BracketSlot;
  bracket: Bracket;
  picks: BracketPicks;
  saveState?: SaveState;
  onPick: (slot: BracketSlot, teamId: string) => void;
}> = ({ slot, bracket, picks, saveState, onPick }) => {
  const seeds: Seeds = Object.fromEntries(
    bracket.seeds.map((t) => [t.seed, t.id])
  );
  const teamsById = new Map(bracket.seeds.map((t) => [t.id, t]));
  const teamIds = slotTeams(slot, seeds, picks);
  const picked = picks[slot];
  const result = bracket.results[slot];
  const isFinal = slot === "F";
  const waitingOn = teamIds.some((id) => id === null);

  return (
    <li
      data-slot={slot}
      className={`rounded-xl border bg-white p-2.5 shadow-card ${
        isFinal
          ? "border-brand/50 bg-brand/5"
          : !picked && !bracket.locked && !waitingOn
          ? "border-brand/40"
          : "border-line"
      }`}
    >
      <div className="mb-1.5 flex items-center justify-between px-0.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">
          {isFinal
            ? `🏆 Champion · ${CHAMPIONSHIP_POINT_VALUE} pts`
            : slotLabel(slot)}
        </span>
        {!picked && !bracket.locked && !waitingOn && !saveState ? (
          <span className="text-xs font-medium text-brand">Needs pick</span>
        ) : (
          <SaveBadge state={saveState} />
        )}
      </div>
      <div className="flex flex-col gap-1.5">
        {teamIds.map((teamId, side) => {
          const team = teamId ? teamsById.get(teamId) : undefined;
          if (!team) {
            return (
              <div
                key={side}
                className="flex min-h-[52px] items-center rounded-lg border-2 border-dashed border-line px-3 text-sm text-muted"
              >
                {sourceLabel(slot, side as 0 | 1)}
                {!bracket.locked && " · pick it above"}
              </div>
            );
          }
          return (
            <BracketTeamButton
              key={side}
              team={team}
              selected={picked === team.id}
              locked={bracket.locked}
              eliminated={bracket.eliminated.includes(team.id)}
              points={
                bracket.points[slot]?.[team.id] ??
                (slot.startsWith("QF")
                  ? (() => {
                      const q = bracket.roundPoints.quarterfinals.find(
                        (x) => x.slot === slot
                      );
                      if (!q) return undefined;
                      return team.id === q.byeTeamId ? q.bye : q.challenger;
                    })()
                  : slot.startsWith("SF")
                  ? bracket.roundPoints.semifinal
                  : undefined)
              }
              result={
                result
                  ? result.winnerTeamId === team.id
                    ? "won"
                    : result.teamIds.includes(team.id)
                    ? "lost"
                    : undefined
                  : undefined
              }
              onPick={() => onPick(slot, team.id)}
            />
          );
        })}
      </div>
    </li>
  );
};

const BracketSection: React.FC<{
  bracket: Bracket;
  picks: BracketPicks;
  saveStates: Record<string, SaveState>;
  notice?: string;
  onPick: (slot: BracketSlot, teamId: string) => void;
}> = ({ bracket, picks, saveStates, notice, onPick }) => {
  const champion = bracket.seeds.find((t) => t.id === picks.F);

  return (
    <section id="bracket" className="mt-8 scroll-mt-28">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Playoff bracket</h2>
        {bracket.lockAt && !bracket.locked && (
          <span className="text-xs text-muted">
            Locks {formatDeadlinePT(bracket.lockAt)}
          </span>
        )}
      </div>

      {!bracket.ready ? (
        <div className="mt-2 rounded-xl border border-dashed border-line p-4 text-sm text-muted">
          The bracket opens once the 12 playoff seeds are posted. Check back
          soon. You&apos;ll pick every round, from the first round to the
          champion, before the playoff starts.
        </div>
      ) : (
        <>
          {bracket.locked ? (
            champion && (
              <p className="mt-2 flex items-center gap-2 text-sm text-ink">
                <span>Your champion:</span>
                <TeamLogo team={champion} size={20} />
                <strong>{champion.name}</strong>
              </p>
            )
          ) : (
            <div className="mt-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-ink">
              <p className="font-semibold">How the bracket works</p>
              <ul className="mt-1 list-disc space-y-1 pl-5">
                <li>
                  Pick the winner of every playoff game <strong>now</strong>,
                  all the way to the champion, just like a March Madness
                  bracket.
                </li>
                <li>
                  Later rounds fill in from your own picks. If you change an
                  early pick, any later picks that relied on it are cleared so
                  you can redo them.
                </li>
                <li>
                  {bracket.lockAt
                    ? `Your bracket locks with the rest of your picks, ${formatDeadlinePT(
                        bracket.lockAt
                      )}, before any games are played.`
                    : "Your bracket locks with the rest of your picks at the first kickoff."}{" "}
                  Correct picks earn that game&apos;s points. Your champion is
                  worth {CHAMPIONSHIP_POINT_VALUE}.
                </li>
              </ul>
              {champion && (
                <p className="mt-2 flex items-center gap-2 border-t border-primary/10 pt-2">
                  <span>Your champion:</span>
                  <TeamLogo team={champion} size={20} />
                  <strong>{champion.name}</strong>
                </p>
              )}
            </div>
          )}

          {notice && (
            <p
              role="status"
              className="mt-2 rounded-lg border border-brand/40 bg-brand/5 px-3 py-2 text-sm text-ink"
            >
              {notice}
            </p>
          )}

          {BRACKET_ROUNDS.map(({ round, label }) => (
            <div key={round} className="mt-4">
              <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
                {label}
              </h3>
              <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {BRACKET.filter((b) => b.round === round).map(({ slot }) => (
                  <BracketSlotCard
                    key={slot}
                    slot={slot}
                    bracket={bracket}
                    picks={picks}
                    saveState={saveStates[`bracket-${slot}`]}
                    onPick={onPick}
                  />
                ))}
              </ul>
            </div>
          ))}
        </>
      )}
    </section>
  );
};

/* ---------------------------------------------------------- Picks screen */

const PicksScreen: React.FC<{
  token: string;
  onSignOut: () => void;
  adminView?: boolean;
}> = ({ token, onSignOut, adminView }) => {
  const utils = trpc.useContext();
  const { data, isLoading, error } = trpc.entry.myEntry.useQuery(
    { token },
    {
      retry: false,
      refetchOnWindowFocus: true,
      // While a game is on, keep scores fresh without a reload.
      refetchInterval: (d) =>
        d?.games.some((g) => g.liveState === "in") ? 60_000 : false,
    }
  );
  // Optimistic state: bowl picks keyed by matchup id, bracket picks by slot.
  const [localPicks, setLocalPicks] = useState<Record<string, string>>({});
  const [localBracket, setLocalBracket] = useState<BracketPicks | null>(null);
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [lastError, setLastError] = useState<string>();
  const [bracketNotice, setBracketNotice] = useState<string>();
  // "Remaining" filter: the games unpicked when it was turned on stay
  // visible (so a card doesn't vanish the moment you pick it).
  const [remainingIds, setRemainingIds] = useState<Set<string> | null>(null);

  const setSave = (key: string, state: SaveState) =>
    setSaveStates((s) => ({ ...s, [key]: state }));

  const savePick = trpc.entry.savePick.useMutation();
  const saveBracketPick = trpc.entry.saveBracketPick.useMutation();

  useEffect(() => {
    if (error?.data?.code === "UNAUTHORIZED") {
      onSignOut();
    }
  }, [error, onSignOut]);

  if (isLoading) {
    return (
      <div className="mt-16 flex justify-center">
        <Loading />
      </div>
    );
  }
  if (!data) {
    return (
      <p className="mt-8 text-center text-incorrect">
        {error?.message ?? "Something went wrong loading your picks."}
      </p>
    );
  }

  const picks = { ...data.picks, ...localPicks };
  const bracketPicks: BracketPicks = localBracket ?? data.bracket.picks;
  const seeds: Seeds = Object.fromEntries(
    data.bracket.seeds.map((t) => [t.seed, t.id])
  );
  const bracketOpen = data.bracket.ready && !data.bracket.locked;
  // Before the deadline: when picks lock. After: "picks are locked" for the
  // first day only, then nothing (it's noise for people checking scores).
  const showDeadlineBanner =
    !data.deadline.locked ||
    !data.deadline.at ||
    Date.now() - new Date(data.deadline.at).getTime() < 24 * 60 * 60 * 1000;
  const bracketPicked = BRACKET_SLOTS.filter((s) => bracketPicks[s]).length;
  const bracketTotal = data.bracket.ready ? BRACKET_SLOTS.length : 0;
  const bowlPicked = data.games.filter((g) => picks[g.id]).length;
  const totalPicks = data.games.length + bracketTotal;
  const pickedCount = bowlPicked + (data.bracket.ready ? bracketPicked : 0);
  const missingOpen =
    data.games.filter((g) => !g.locked && !picks[g.id]).length +
    (bracketOpen ? bracketTotal - bracketPicked : 0);

  const pickGame = async (gameId: string, teamId: string) => {
    setLocalPicks((p) => ({ ...p, [gameId]: teamId }));
    setSave(gameId, "saving");
    try {
      await savePick.mutateAsync({ token, matchupId: gameId, teamId });
      setSave(gameId, "saved");
      setLastError(undefined);
    } catch (e) {
      setSave(gameId, "error");
      setLastError(e instanceof Error ? e.message : "Couldn't save that pick");
      setLocalPicks((p) => {
        const next = { ...p };
        delete next[gameId];
        return next;
      });
      utils.entry.myEntry.invalidate();
    }
  };

  const pickBracket = async (slot: BracketSlot, teamId: string) => {
    if (bracketPicks[slot] === teamId) return;
    const before = bracketPicks;
    const optimistic = prunePicks(seeds, { ...before, [slot]: teamId });
    setLocalBracket(optimistic.picks);
    const key = `bracket-${slot}`;
    setSave(key, "saving");
    try {
      const result = await saveBracketPick.mutateAsync({ token, slot, teamId });
      setLocalBracket(result.picks);
      setSave(key, "saved");
      setLastError(undefined);
      setBracketNotice(
        result.removed.length
          ? `Cleared ${result.removed.length} later ${
              result.removed.length === 1 ? "pick" : "picks"
            } that relied on your old choice: ${result.removed
              .map(slotLabel)
              .join(", ")}. Pick ${
              result.removed.length === 1 ? "it" : "them"
            } again below.`
          : undefined
      );
    } catch (e) {
      setLocalBracket(before);
      setSave(key, "error");
      setLastError(e instanceof Error ? e.message : "Couldn't save that pick");
      utils.entry.myEntry.invalidate();
    }
  };

  const jumpLinks = [
    {
      href: "#bowls",
      label: "Bowls",
      done: bowlPicked,
      total: data.games.length,
    },
    {
      href: "#bracket",
      label: "🏆 Bracket",
      done: bracketPicked,
      total: bracketTotal,
    },
  ].filter((l) => l.total > 0);
  // After the deadline the bar is only section shortcuts: drop it when
  // there's just one section.
  const showStickyBar =
    !data.deadline.locked || jumpLinks.length > 1 || !!lastError;

  return (
    <div className="mx-auto max-w-2xl px-3 pb-24 sm:px-4">
      {adminView && (
        <div className="mt-3 rounded-lg border border-brand/40 bg-brand/10 px-3 py-2 text-sm text-ink">
          <strong>Admin view:</strong> you&apos;re editing{" "}
          {data.participant.name}&apos;s picks. Changes save to their entry.
        </div>
      )}
      <div className="mt-4 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold text-primary sm:text-3xl">
            {data.participant.name}
          </h1>
          <p className="text-sm font-medium text-[#4c5563]">
            {data.season.displayName} Picks
          </p>
          <p className="flex min-w-0 gap-1 text-xs text-muted sm:text-sm">
            <span className="truncate">{data.participant.email}</span>
            <span aria-hidden>·</span>
            <button className="shrink-0 underline" onClick={onSignOut}>
              Not you?
            </button>
          </p>
        </div>
        <Link
          href={`/user/${data.participant.id}/picks`}
          className="shrink-0 text-xs text-primary underline sm:text-sm"
        >
          Public view
        </Link>
      </div>

      {showDeadlineBanner && (
        <div
          className={`mt-3 rounded-xl border px-3 py-2 text-sm ${
            data.deadline.locked
              ? "border-line bg-header-bg text-ink"
              : "border-brand/30 bg-brand/5 text-ink"
          }`}
        >
          {data.deadline.locked ? (
            <>
              <strong>🔒 Picks are locked.</strong> Everyone&apos;s picks are
              now public on the{" "}
              <Link href="/" className="font-medium text-primary underline">
                standings
              </Link>
              .
            </>
          ) : data.deadline.at ? (
            <>
              <strong>
                ⏰ All picks lock {formatDeadlinePT(data.deadline.at)}.
              </strong>{" "}
              Change anything until then. Nobody can see your picks until the
              deadline.
            </>
          ) : (
            <>
              <strong>⏰ All picks lock at the first kickoff.</strong> Nobody
              can see your picks until then.
            </>
          )}
        </div>
      )}

      {showStickyBar && (
        <div className="sticky top-0 z-10 -mx-3 mt-3 border-b border-line bg-white/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
          {!data.deadline.locked && (
            <>
              <div className="flex justify-between text-sm">
                <span className="font-medium">
                  {pickedCount} of {totalPicks} picks made
                </span>
                <span className="text-muted">
                  {missingOpen === 0
                    ? "All set! Saves as you tap"
                    : `${missingOpen} left`}
                </span>
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded bg-line">
                <div
                  className="h-full bg-primary transition-all"
                  style={{
                    width: `${
                      totalPicks ? (pickedCount / totalPicks) * 100 : 0
                    }%`,
                  }}
                />
              </div>
            </>
          )}
          <nav
            className={`${
              data.deadline.locked ? "" : "mt-2 "
            }flex gap-2 overflow-x-auto text-xs`}
          >
            {jumpLinks.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className={`whitespace-nowrap rounded-full border px-3 py-1 ${
                  l.done === l.total && !data.deadline.locked
                    ? "border-correct/40 bg-correct/5 text-correct"
                    : "border-line bg-white text-ink"
                }`}
              >
                {l.label}
                {!data.deadline.locked && ` ${l.done}/${l.total}`}
              </a>
            ))}
          </nav>
          {lastError && (
            <p className="mt-2 text-sm text-incorrect">{lastError}</p>
          )}
        </div>
      )}

      {totalPicks > 0 && missingOpen === 0 && !data.deadline.locked && (
        <div className="mt-4 rounded-xl border border-correct/30 bg-correct/5 p-3 text-sm text-ink">
          <strong className="text-correct">You&apos;re all set!</strong> Your
          picks are saved.
          {data.deadline.at &&
            ` You can change any of them until ${formatDeadlinePT(
              data.deadline.at
            )}.`}
        </div>
      )}

      {data.games.length === 0 && !data.bracket.ready ? (
        <p className="mt-8 text-center text-muted">
          The bowl matchups aren&apos;t in yet. Check back soon!
        </p>
      ) : (
        <>
          {data.games.length > 0 && (
            <section id="bowls" className="mt-6 scroll-mt-28">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="text-lg font-semibold">Bowl games</h2>
                {!data.deadline.locked && (
                  <div
                    role="group"
                    aria-label="Show games"
                    className="flex rounded-full border border-line p-0.5 text-xs"
                  >
                    {[
                      { label: `All (${data.games.length})`, on: false },
                      {
                        label: `Remaining (${
                          data.games.filter((g) => !picks[g.id]).length
                        })`,
                        on: true,
                      },
                    ].map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={(remainingIds !== null) === opt.on}
                        onClick={() =>
                          setRemainingIds(
                            opt.on
                              ? new Set(
                                  data.games
                                    .filter((g) => !picks[g.id])
                                    .map((g) => g.id)
                                )
                              : null
                          )
                        }
                        className={`rounded-full px-3 py-1 ${
                          (remainingIds !== null) === opt.on
                            ? "bg-primary font-medium text-white"
                            : "text-ink"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {remainingIds?.size === 0 && (
                <p className="rounded-xl border border-correct/30 bg-correct/5 p-3 text-sm">
                  Every bowl is picked. 🎉
                </p>
              )}
              <ul className="space-y-2">
                {data.games
                  .filter((g) => !remainingIds || remainingIds.has(g.id))
                  .map((game) => (
                    <GameCard
                      key={game.id}
                      game={game}
                      pickedTeamId={picks[game.id]}
                      saveState={saveStates[game.id]}
                      onPick={(teamId) => pickGame(game.id, teamId)}
                    />
                  ))}
              </ul>
            </section>
          )}

          <BracketSection
            bracket={data.bracket}
            picks={bracketPicks}
            saveStates={saveStates}
            notice={bracketNotice}
            onPick={pickBracket}
          />
        </>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ Page */

const PlayPage: NextPage = () => {
  const router = useRouter();
  // undefined = not read from localStorage yet; null = signed out
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [linkEmail, setLinkEmail] = useState<string>();
  const [adminView, setAdminView] = useState(false);

  useEffect(() => {
    if (!router.isReady) return;
    const tokenParam = router.query.token;
    if (typeof tokenParam === "string" && tokenParam.includes(".")) {
      // Admin "open as participant" link: kept in memory only, so it never
      // replaces the admin's own saved entry on this device.
      setAdminView(true);
      setToken(tokenParam);
      router.replace("/play", undefined, { shallow: true });
      return;
    }
    const emailParam = router.query.email;
    if (typeof emailParam === "string" && emailParam.includes("@")) {
      // A personal invite link always wins, so a shared device switches to
      // whoever's link was opened. Drop it from the URL afterwards.
      window.localStorage.removeItem(TOKEN_KEY);
      setLinkEmail(emailParam);
      setToken(null);
      router.replace("/play", undefined, { shallow: true });
      return;
    }
    setToken((current) =>
      current === undefined ? window.localStorage.getItem(TOKEN_KEY) : current
    );
  }, [router]);

  const saveToken = (t: string) => {
    window.localStorage.setItem(TOKEN_KEY, t);
    setToken(t);
  };
  const signOut = React.useCallback(() => {
    if (adminView) {
      // Leave the admin's own saved entry (if any) alone.
      setAdminView(false);
      setToken(window.localStorage.getItem(TOKEN_KEY));
      return;
    }
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, [adminView]);

  return (
    <>
      <HeadMetadata />
      <main className="min-h-screen bg-white">
        <Nav />
        {token === undefined ? null : token ? (
          <PicksScreen
            token={token}
            onSignOut={signOut}
            adminView={adminView}
          />
        ) : (
          <div className="px-4">
            <EmailStep onToken={saveToken} initialEmail={linkEmail} />
          </div>
        )}
      </main>
    </>
  );
};

export default PlayPage;
