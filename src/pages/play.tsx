import { type NextPage } from "next";
import Link from "next/link";
import { useRouter } from "next/router";
import React, { useEffect, useState } from "react";

import HeadMetadata from "components/HeadMetadata";
import Nav from "components/navigation/Nav";
import Loading from "components/Loading";
import TeamLogo from "components/TeamLogo";
import { formatTime } from "components/date-time";
import { CHAMPIONSHIP_POINT_VALUE } from "server/constants/point-constants";
import { trpc, type RouterOutputs } from "utils/trpc";
import { PLAYOFF_ROUNDS } from "utils/playoff";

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

const TeamButton: React.FC<{
  team: EntryGame["homeTeam"];
  points: number | null;
  selected: boolean;
  locked: boolean;
  result?: "won" | "lost";
  score?: number | null;
  onPick: () => void;
}> = ({ team, points, selected, locked, result, score, onPick }) => (
  <button
    type="button"
    disabled={locked}
    aria-pressed={selected}
    onClick={onPick}
    className={`flex min-h-[56px] flex-1 items-center gap-2 rounded-lg border-2 px-2 py-2 text-left transition-colors active:scale-[0.98] ${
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
    <TeamLogo team={team} size={28} />
    <span className="flex min-w-0 flex-1 flex-col">
      <span className="text-sm font-medium leading-tight">{team.name}</span>
      <span
        className={`text-xs ${
          selected ? "font-semibold text-primary" : "text-muted"
        }`}
      >
        {points ?? "?"} pts
      </span>
    </span>
    {score !== undefined && score !== null && (
      <span
        className={`text-base tabular-nums ${
          result === "won" ? "font-bold" : "text-muted"
        }`}
      >
        {score}
      </span>
    )}
  </button>
);

const SaveBadge: React.FC<{ state?: SaveState; locked: boolean }> = ({
  state,
  locked,
}) => {
  if (state === "saving") {
    return <span className="text-xs text-muted/70">Saving...</span>;
  }
  if (state === "saved") {
    return <span className="text-xs font-medium text-correct">✓ Saved</span>;
  }
  if (state === "error") {
    return <span className="text-xs text-incorrect">Not saved</span>;
  }
  if (locked) {
    return <span className="text-xs text-muted/70">🔒 Locked</span>;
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
            {formatTime(game.startDate)}
            {game.tvChannel && ` · ${game.tvChannel}`}
          </div>
        </div>
        <div className="shrink-0 pt-0.5">
          {!pickedTeamId && game.locked ? (
            <span className="text-xs text-muted/70">Missed</span>
          ) : !pickedTeamId && !game.locked && !saveState ? (
            <span className="text-xs font-medium text-brand">Needs pick</span>
          ) : (
            <SaveBadge state={saveState} locked={game.locked} />
          )}
        </div>
      </div>
      <div className="flex gap-2">
        {[
          {
            team: game.awayTeam,
            points: game.awayPointValue,
            score: game.awayScore,
          },
          {
            team: game.homeTeam,
            points: game.homePointValue,
            score: game.homeScore,
          },
        ].map(({ team, points, score }) => (
          <TeamButton
            key={team.id}
            team={team}
            points={points}
            selected={pickedTeamId === team.id}
            locked={game.locked}
            result={resultFor(team.id)}
            score={final ? score : undefined}
            onPick={() => onPick(team.id)}
          />
        ))}
      </div>
    </li>
  );
};

/* ----------------------------------------------------- Champion picker */

const ChampionPicker: React.FC<{
  championship: Entry["championship"];
  selectedTeamId: string;
  saveState?: SaveState;
  onPick: (teamId: string) => void;
}> = ({ championship, selectedTeamId, saveState, onPick }) => {
  const playoffTeams = championship.options.filter((t) => t.inPlayoff);
  const otherTeams = championship.options.filter((t) => !t.inPlayoff);
  const selected = championship.options.find((t) => t.id === selectedTeamId);
  const selectedIsOther = otherTeams.some((t) => t.id === selectedTeamId);

  const tile = (team: typeof championship.options[number]) => {
    const isSelected = team.id === selectedTeamId;
    return (
      <button
        key={team.id}
        type="button"
        disabled={championship.locked}
        aria-pressed={isSelected}
        onClick={() => onPick(team.id)}
        className={`flex flex-col items-center gap-1 rounded-lg border-2 px-1 py-2 text-center transition-colors ${
          isSelected
            ? "border-primary bg-primary/5"
            : "border-transparent bg-white"
        } ${championship.locked && !isSelected ? "opacity-50" : ""}`}
      >
        <TeamLogo team={team} size={36} />
        <span className="text-[11px] font-medium leading-tight">
          {team.name}
        </span>
        {team.eliminated && (
          <span className="text-[10px] font-semibold uppercase text-incorrect">
            Out
          </span>
        )}
      </button>
    );
  };

  return (
    <section
      id="champion"
      className="scroll-mt-28 rounded-xl border border-brand/40 bg-brand/5 p-3"
    >
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">
          🏆 National Champion · {CHAMPIONSHIP_POINT_VALUE} pts
        </h2>
        <SaveBadge state={saveState} locked={championship.locked} />
      </div>
      <p className="mt-1 text-xs text-ink">
        Pick who wins it all.{" "}
        {championship.locksAt &&
          `Locks when the first bowl kicks off (${formatTime(
            championship.locksAt
          )}). `}
        This is also your pick for the title game. You don&apos;t pick that game
        separately.
      </p>
      {selected && (
        <p className="mt-2 text-sm">
          Your champion: <strong>{selected.name}</strong>
          {selected.eliminated ? (
            <span className="text-incorrect"> (eliminated, 0 pts)</span>
          ) : championship.locked ? (
            <span className="text-correct"> (still alive)</span>
          ) : null}
        </p>
      )}
      {playoffTeams.length > 0 && (
        <>
          <h3 className="mt-3 mb-1 text-xs font-semibold uppercase tracking-wide text-muted">
            Playoff teams
          </h3>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {playoffTeams.map(tile)}
          </div>
        </>
      )}
      {otherTeams.length > 0 && (
        <details
          className="mt-3"
          open={playoffTeams.length === 0 || selectedIsOther}
        >
          <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wide text-muted">
            {playoffTeams.length > 0
              ? `Other teams (${otherTeams.length})`
              : `All teams (${otherTeams.length})`}
          </summary>
          <div className="mt-1 grid grid-cols-3 gap-1.5 sm:grid-cols-4">
            {otherTeams.map(tile)}
          </div>
        </details>
      )}
    </section>
  );
};

/* ------------------------------------------------------ Playoff section */

const PlayoffSection: React.FC<{
  games: EntryGame[];
  championship: Entry["championship"];
  championTeamId: string;
  renderGame: (game: EntryGame) => React.ReactNode;
}> = ({ games, championship, championTeamId, renderGame }) => {
  const champion = championship.options.find((t) => t.id === championTeamId);
  const rounds = PLAYOFF_ROUNDS.filter((r) => r.round !== "championship");
  const title = championship.titleGame;
  const titleMatchup =
    title &&
    ![title.awayTeam, title.homeTeam].some((t) => /^TBD\b/.test(t.name))
      ? `${title.awayTeam.name} vs ${title.homeTeam.name}`
      : null;

  return (
    <section id="playoff" className="mt-6 scroll-mt-28">
      <h2 className="text-lg font-semibold">College Football Playoff</h2>
      <div className="mt-2 rounded-xl border border-primary/20 bg-primary/5 p-3 text-sm text-ink">
        <p className="font-semibold text-ink">How playoff picks work</p>
        <ul className="mt-1 list-disc space-y-1 pl-5">
          <li>
            Each playoff game is its own pick, worth the points shown, just like
            a bowl.
          </li>
          <li>
            Later rounds show up here once both teams are set.{" "}
            <strong>Come back after each round</strong> to pick them. You can
            pick any game until it kicks off.
          </li>
          <li>
            The title game is covered by your{" "}
            <a href="#champion" className="underline">
              National Champion pick
            </a>{" "}
            ({CHAMPIONSHIP_POINT_VALUE} pts). If that team gets knocked out
            early, those points are gone.
          </li>
        </ul>
      </div>

      {rounds.map(({ round, label, games: expected }, i) => {
        const roundGames = games.filter((g) => g.round === round);
        const missing = Math.max(0, expected - roundGames.length);
        const previous = rounds[i - 1]?.label;
        return (
          <div key={round} className="mt-4">
            <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
              {label}
            </h3>
            <ul className="space-y-2">
              {roundGames.map(renderGame)}
              {Array.from({ length: missing }).map((_, j) => (
                <li
                  key={`${round}-tbd-${j}`}
                  className="rounded-xl border border-dashed border-line px-3 py-3 text-sm text-muted"
                >
                  {previous
                    ? `Matchup set after the ${previous.toLowerCase()}. Check back to pick.`
                    : "Matchup to be announced."}
                </li>
              ))}
            </ul>
          </div>
        );
      })}

      <div className="mt-4">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">
          National Championship
        </h3>
        <div className="flex items-center gap-3 rounded-xl border border-brand/40 bg-brand/5 p-3">
          {champion ? (
            <TeamLogo team={champion} size={32} />
          ) : (
            <span className="text-2xl">🏆</span>
          )}
          <div className="text-sm">
            <div className="font-semibold">
              {titleMatchup ?? "Title game"}
              {championship.titleGame &&
                ` · ${formatTime(championship.titleGame.startDate)}`}
            </div>
            <div className="text-ink">
              {champion ? (
                <>
                  Your pick: <strong>{champion.name}</strong> (
                  {CHAMPIONSHIP_POINT_VALUE} pts, from your champion pick)
                </>
              ) : (
                <a href="#champion" className="underline">
                  Make your champion pick
                </a>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ---------------------------------------------------------- Picks screen */

const PicksScreen: React.FC<{ token: string; onSignOut: () => void }> = ({
  token,
  onSignOut,
}) => {
  const utils = trpc.useContext();
  const { data, isLoading, error } = trpc.entry.myEntry.useQuery(
    { token },
    { retry: false, refetchOnWindowFocus: true }
  );
  // Optimistic picks, keyed by matchup id ("championship" for the title pick)
  const [localPicks, setLocalPicks] = useState<Record<string, string>>({});
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [lastError, setLastError] = useState<string>();

  const setSave = (key: string, state: SaveState) =>
    setSaveStates((s) => ({ ...s, [key]: state }));

  const savePick = trpc.entry.savePick.useMutation();
  const saveChampionship = trpc.entry.saveChampionshipPick.useMutation();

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
  const championTeamId =
    localPicks.championship ?? data.championship.teamId ?? "";
  const bowlGames = data.games.filter((g) => !g.round);
  const playoffGames = data.games.filter((g) => g.round);
  const countPicked = (games: EntryGame[]) =>
    games.filter((g) => picks[g.id]).length;
  const totalPicks = data.games.length + 1;
  const pickedCount = countPicked(data.games) + (championTeamId ? 1 : 0);
  const missingOpen =
    data.games.filter((g) => !g.locked && !picks[g.id]).length +
    (!championTeamId && !data.championship.locked ? 1 : 0);

  const persist = async (key: string, save: () => Promise<unknown>) => {
    setSave(key, "saving");
    try {
      await save();
      setSave(key, "saved");
      setLastError(undefined);
    } catch (e) {
      setSave(key, "error");
      setLastError(e instanceof Error ? e.message : "Couldn't save that pick");
      setLocalPicks((p) => {
        const next = { ...p };
        delete next[key];
        return next;
      });
      utils.entry.myEntry.invalidate();
    }
  };

  const pickGame = (gameId: string, teamId: string) => {
    setLocalPicks((p) => ({ ...p, [gameId]: teamId }));
    persist(gameId, () =>
      savePick.mutateAsync({ token, matchupId: gameId, teamId })
    );
  };

  const pickChampion = (teamId: string) => {
    setLocalPicks((p) => ({ ...p, championship: teamId }));
    persist("championship", () =>
      saveChampionship.mutateAsync({ token, teamId })
    );
  };

  const renderGame = (game: EntryGame) => (
    <GameCard
      key={game.id}
      game={game}
      pickedTeamId={picks[game.id]}
      saveState={saveStates[game.id]}
      onPick={(teamId) => pickGame(game.id, teamId)}
    />
  );

  const jumpLinks = [
    {
      href: "#champion",
      label: "🏆 Champ",
      done: championTeamId ? 1 : 0,
      total: 1,
    },
    {
      href: "#bowls",
      label: "Bowls",
      done: countPicked(bowlGames),
      total: bowlGames.length,
    },
    {
      href: "#playoff",
      label: "Playoff",
      done: countPicked(playoffGames),
      total: playoffGames.length,
    },
  ].filter((l) => l.total > 0);

  return (
    <div className="mx-auto max-w-2xl px-3 pb-24 sm:px-4">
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

      <div className="sticky top-0 z-10 -mx-3 mt-3 border-b border-line bg-white/95 px-3 py-2 backdrop-blur sm:-mx-4 sm:px-4">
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
            style={{ width: `${(pickedCount / totalPicks) * 100}%` }}
          />
        </div>
        <nav className="mt-2 flex gap-2 overflow-x-auto text-xs">
          {jumpLinks.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className={`whitespace-nowrap rounded-full border px-3 py-1 ${
                l.done === l.total
                  ? "border-correct/40 bg-correct/5 text-correct"
                  : "border-line bg-white text-ink"
              }`}
            >
              {l.label} {l.done}/{l.total}
            </a>
          ))}
        </nav>
        {lastError && (
          <p className="mt-2 text-sm text-incorrect">{lastError}</p>
        )}
      </div>

      {data.games.length > 0 && missingOpen === 0 && (
        <div className="mt-4 rounded-xl border border-correct/30 bg-correct/5 p-3 text-sm text-ink">
          <strong className="text-correct">You&apos;re all set!</strong> Your
          picks are saved, and you can change any of them until kickoff.
          {playoffGames.length > 0 &&
            " Come back to this same link after each playoff round to pick the next games."}
        </div>
      )}

      {data.games.length === 0 ? (
        <p className="mt-8 text-center text-muted">
          The bowl matchups aren&apos;t in yet. Check back soon!
        </p>
      ) : (
        <>
          <div className="mt-4">
            <ChampionPicker
              championship={data.championship}
              selectedTeamId={championTeamId}
              saveState={saveStates.championship}
              onPick={pickChampion}
            />
          </div>

          {bowlGames.length > 0 && (
            <section id="bowls" className="mt-6 scroll-mt-28">
              <h2 className="mb-2 text-lg font-semibold">Bowl games</h2>
              <ul className="space-y-2">{bowlGames.map(renderGame)}</ul>
            </section>
          )}

          <PlayoffSection
            games={playoffGames}
            championship={data.championship}
            championTeamId={championTeamId}
            renderGame={renderGame}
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

  useEffect(() => {
    if (!router.isReady) return;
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
    window.localStorage.removeItem(TOKEN_KEY);
    setToken(null);
  }, []);

  return (
    <>
      <HeadMetadata />
      <main className="min-h-screen bg-white">
        <Nav />
        {token === undefined ? null : token ? (
          <PicksScreen token={token} onSignOut={signOut} />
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
