import { type NextPage } from "next";
import Image from "next/image";
import Link from "next/link";
import React, { useEffect, useState } from "react";
import { type FootballTeam } from "@prisma/client";

import HeadMetadata from "components/HeadMetadata";
import Nav from "components/navigation/Nav";
import Loading from "components/Loading";
import { formatTime } from "components/date-time";
import { CHAMPIONSHIP_POINT_VALUE } from "server/constants/point-constants";
import { trpc, type RouterOutputs } from "utils/trpc";

const TOKEN_KEY = "bowlpickem.entryToken";

type Entry = RouterOutputs["entry"]["myEntry"];
type EntryGame = Entry["games"][number];
type SaveState = "saving" | "saved" | "error";

/* ---------------------------------------------------------------- Sign in */

const EmailStep: React.FC<{ onToken: (token: string) => void }> = ({
  onToken,
}) => {
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [needsName, setNeedsName] = useState(false);
  const identify = trpc.entry.identify.useMutation({
    onSuccess: (result) => {
      if (result.status === "needs-name") {
        setNeedsName(true);
        return;
      }
      onToken(result.token);
    },
  });

  return (
    <form
      className="mx-auto mt-8 flex max-w-md flex-col space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
      onSubmit={(e) => {
        e.preventDefault();
        identify.mutate({
          email,
          name: needsName ? name : undefined,
        });
      }}
    >
      <div>
        <h1 className="text-2xl font-semibold">Make your bowl picks</h1>
        <p className="mt-1 text-sm text-slate-500">
          No account or password. Just your email, so we can keep track of your
          picks.
        </p>
      </div>
      <label className="flex flex-col text-sm font-medium text-slate-700">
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
          className="mt-1 rounded border border-slate-300 px-3 py-2 text-base font-normal"
          placeholder="you@example.com"
        />
      </label>
      {needsName && (
        <label className="flex flex-col text-sm font-medium text-slate-700">
          Looks like you&apos;re new. What name should we show on the standings?
          <input
            type="text"
            required
            autoFocus
            autoComplete="name"
            maxLength={60}
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 rounded border border-slate-300 px-3 py-2 text-base font-normal"
            placeholder="First and last name"
          />
        </label>
      )}
      {identify.error && (
        <p className="text-sm text-red-600">{identify.error.message}</p>
      )}
      <button
        type="submit"
        disabled={identify.isLoading}
        className="rounded bg-blue-600 py-2.5 font-medium text-white disabled:opacity-60"
      >
        {identify.isLoading
          ? "One sec..."
          : needsName
          ? "Join the pool"
          : "Continue"}
      </button>
      {needsName && (
        <button
          type="button"
          className="text-sm text-slate-500 underline"
          onClick={() => setNeedsName(false)}
        >
          Use a different email
        </button>
      )}
    </form>
  );
};

/* ------------------------------------------------------------ Pick cards */

const TeamLogo: React.FC<{ team: FootballTeam }> = ({ team }) =>
  team.logo ? (
    <Image alt="" width={28} height={28} src={team.logo} />
  ) : (
    <span className="inline-block h-7 w-7 rounded-full bg-slate-200" />
  );

const TeamButton: React.FC<{
  team: FootballTeam;
  points: number | null;
  selected: boolean;
  locked: boolean;
  onPick: () => void;
}> = ({ team, points, selected, locked, onPick }) => (
  <button
    type="button"
    disabled={locked}
    aria-pressed={selected}
    onClick={onPick}
    className={`flex flex-1 items-center space-x-2 rounded-md border-2 px-3 py-3 text-left transition-colors ${
      selected
        ? "border-blue-600 bg-blue-50"
        : "border-slate-200 bg-white hover:border-slate-400"
    } ${locked ? "cursor-not-allowed opacity-60 hover:border-slate-200" : ""}`}
  >
    <TeamLogo team={team} />
    <span className="flex-1 text-sm font-medium leading-tight">
      {team.name}
    </span>
    <span
      className={`whitespace-nowrap text-xs ${
        selected ? "font-semibold text-blue-700" : "text-slate-500"
      }`}
    >
      {points ?? "?"} pts
    </span>
  </button>
);

const SaveBadge: React.FC<{ state?: SaveState; locked: boolean }> = ({
  state,
  locked,
}) => {
  if (locked) {
    return <span className="text-xs text-slate-400">Locked</span>;
  }
  if (state === "saving") {
    return <span className="text-xs text-slate-400">Saving...</span>;
  }
  if (state === "saved") {
    return <span className="text-xs text-green-600">Saved</span>;
  }
  if (state === "error") {
    return <span className="text-xs text-red-600">Not saved</span>;
  }
  return null;
};

const GameCard: React.FC<{
  game: EntryGame;
  pickedTeamId?: string;
  saveState?: SaveState;
  onPick: (teamId: string) => void;
}> = ({ game, pickedTeamId, saveState, onPick }) => (
  <li className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
    <div className="mb-3 flex items-baseline justify-between">
      <div>
        <div className="font-semibold">{game.name}</div>
        <div className="text-xs text-slate-500">
          {formatTime(game.startDate)}
          {game.tvChannel && ` on ${game.tvChannel}`}
        </div>
      </div>
      <SaveBadge state={saveState} locked={game.locked} />
    </div>
    <div className="flex flex-col space-y-2 sm:flex-row sm:space-y-0 sm:space-x-2">
      <TeamButton
        team={game.awayTeam}
        points={game.awayPointValue}
        selected={pickedTeamId === game.awayTeam.id}
        locked={game.locked}
        onPick={() => onPick(game.awayTeam.id)}
      />
      <TeamButton
        team={game.homeTeam}
        points={game.homePointValue}
        selected={pickedTeamId === game.homeTeam.id}
        locked={game.locked}
        onPick={() => onPick(game.homeTeam.id)}
      />
    </div>
  </li>
);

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
      <p className="mt-8 text-center text-red-600">
        {error?.message ?? "Something went wrong loading your picks."}
      </p>
    );
  }

  const picks = { ...data.picks, ...localPicks };
  const championshipTeamId =
    localPicks.championship ?? data.championship.teamId ?? "";
  const openGames = data.games.filter((g) => !g.locked);
  const pickedCount = data.games.filter((g) => picks[g.id]).length;
  const missingOpen = openGames.filter((g) => !picks[g.id]).length;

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

  return (
    <div className="mx-auto max-w-2xl px-4 pb-24">
      <div className="mt-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold">
            {data.participant.name}&apos;s picks
          </h1>
          <p className="text-sm text-slate-500">
            {data.season.displayName} season &middot; {data.participant.email}{" "}
            &middot;{" "}
            <button className="underline" onClick={onSignOut}>
              Not you?
            </button>
          </p>
        </div>
        <Link
          href={`/user/${data.participant.id}/picks`}
          className="text-sm text-blue-700 underline"
        >
          Public view
        </Link>
      </div>

      <div className="sticky top-0 z-10 -mx-4 mt-4 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="flex justify-between text-sm">
          <span className="font-medium">
            {pickedCount} of {data.games.length} bowls picked
          </span>
          <span className="text-slate-500">
            {missingOpen === 0
              ? "All set! Picks save as you tap."
              : `${missingOpen} left to pick`}
          </span>
        </div>
        <div className="mt-2 h-2 overflow-hidden rounded bg-slate-200">
          <div
            className="h-full bg-blue-600 transition-all"
            style={{
              width: `${
                data.games.length ? (pickedCount / data.games.length) * 100 : 0
              }%`,
            }}
          />
        </div>
        {lastError && <p className="mt-2 text-sm text-red-600">{lastError}</p>}
      </div>

      {data.games.length === 0 && (
        <p className="mt-8 text-center text-slate-500">
          The bowl matchups aren&apos;t in yet. Check back soon!
        </p>
      )}

      {data.championship.options.length > 0 && (
        <section className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold">
              National Champion ({CHAMPIONSHIP_POINT_VALUE} pts)
            </h2>
            <SaveBadge
              state={saveStates.championship}
              locked={data.championship.locked}
            />
          </div>
          <p className="mb-2 text-xs text-slate-600">
            {data.championship.locksAt
              ? `Locks when the first bowl kicks off (${formatTime(
                  data.championship.locksAt
                )}).`
              : "Pick who wins it all."}
          </p>
          <select
            className="w-full rounded border border-slate-300 bg-white px-3 py-2"
            value={championshipTeamId}
            disabled={data.championship.locked}
            onChange={(e) => e.target.value && pickChampion(e.target.value)}
          >
            <option value="">Choose a team...</option>
            {data.championship.options.map((team) => (
              <option key={team.id} value={team.id}>
                {team.name}
              </option>
            ))}
          </select>
        </section>
      )}

      <ul className="mt-4 space-y-3">
        {data.games.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            pickedTeamId={picks[game.id]}
            saveState={saveStates[game.id]}
            onPick={(teamId) => pickGame(game.id, teamId)}
          />
        ))}
      </ul>
    </div>
  );
};

/* ------------------------------------------------------------------ Page */

const PlayPage: NextPage = () => {
  // undefined = not read from localStorage yet; null = signed out
  const [token, setToken] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    setToken(window.localStorage.getItem(TOKEN_KEY));
  }, []);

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
      <main className="min-h-screen bg-slate-50">
        <Nav />
        {token === undefined ? null : token ? (
          <PicksScreen token={token} onSignOut={signOut} />
        ) : (
          <div className="px-4">
            <EmailStep onToken={saveToken} />
          </div>
        )}
      </main>
    </>
  );
};

export default PlayPage;
