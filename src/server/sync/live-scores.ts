import { waitUntil } from "@vercel/functions";
import { type FootballMatchup, type Season } from "@prisma/client";
import {
  fetchPostseasonScoreboard,
  type EspnGame,
} from "server/datasources/espn";
import { prisma } from "server/db/client";
import { settlePicks } from "./settle-picks";

// Page views share one ESPN fetch per this window.
const REFRESH_EVERY_MS = 60 * 1000;
// Check this long before kickoff, so a game shows as live right away.
const KICKOFF_LEEWAY_MS = 5 * 60 * 1000;

type MatchupLike = Pick<
  FootballMatchup,
  | "id"
  | "apiId"
  | "startDate"
  | "completed"
  | "homeScore"
  | "awayScore"
  | "homeSpread"
  | "overUnder"
  | "liveState"
  | "liveDetail"
  | "homeRecord"
  | "awayRecord"
> & {
  homeTeam: { apiId: string };
  awayTeam: { apiId: string };
};

type MatchupUpdate = Pick<
  FootballMatchup,
  | "completed"
  | "homeScore"
  | "awayScore"
  | "homeSpread"
  | "overUnder"
  | "liveState"
  | "liveDetail"
  | "homeRecord"
  | "awayRecord"
>;

/**
 * What changes for one of our games given ESPN's version of it, or null if
 * nothing does. ESPN's home and away can be swapped relative to ours (neutral
 * sites), so sides are matched by team.
 */
export const liveUpdateFor = (
  matchup: MatchupLike,
  game: EspnGame
): MatchupUpdate | null => {
  const swapped =
    game.homeTeamApiId === matchup.awayTeam.apiId &&
    game.awayTeamApiId === matchup.homeTeam.apiId;
  const homeScore = swapped ? game.awayScore : game.homeScore;
  const awayScore = swapped ? game.homeScore : game.awayScore;
  const espnSpread =
    game.homeSpread === null
      ? null
      : swapped
      ? -game.homeSpread
      : game.homeSpread;

  // Records going into the game: frozen once it's over, so the bowl result
  // doesn't change the record shown next to it.
  const beforeFinal = game.state !== "post";
  const homeRecord = swapped ? game.awayRecord : game.homeRecord;
  const awayRecord = swapped ? game.homeRecord : game.awayRecord;

  const next: MatchupUpdate = {
    // Never un-finish a game: a settled result stays settled.
    completed: matchup.completed || game.completed,
    homeScore: game.state === "pre" ? matchup.homeScore : homeScore,
    awayScore: game.state === "pre" ? matchup.awayScore : awayScore,
    // Books pull the line at kickoff; keep the last one.
    homeSpread: espnSpread ?? matchup.homeSpread,
    // Totals don't depend on which side is home.
    overUnder: game.overUnder ?? matchup.overUnder,
    liveState: game.state,
    liveDetail: game.detail,
    homeRecord: (beforeFinal && homeRecord) || matchup.homeRecord,
    awayRecord: (beforeFinal && awayRecord) || matchup.awayRecord,
  };
  // A finished game needs both scores before it can count.
  if (next.completed && (next.homeScore === null || next.awayScore === null)) {
    next.completed = matchup.completed;
  }
  const changed = (Object.keys(next) as (keyof MatchupUpdate)[]).some(
    (k) => next[k] !== matchup[k]
  );
  return changed ? next : null;
};

/** Finds ESPN's game for one of ours: same id, else the same two teams. */
export const matchEspnGame = (
  matchup: MatchupLike,
  games: EspnGame[]
): EspnGame | undefined => {
  const byId = games.find((g) => g.id === matchup.apiId);
  if (byId) return byId;
  const teams = [matchup.homeTeam.apiId, matchup.awayTeam.apiId].sort().join();
  return games.find(
    (g) =>
      [g.homeTeamApiId, g.awayTeamApiId].sort().join() === teams &&
      (!g.startDate ||
        Math.abs(g.startDate.getTime() - matchup.startDate.getTime()) <
          3 * 24 * 60 * 60 * 1000)
  );
};

/** Stores ESPN's team abbreviations ("TENN") for the live score chips. */
const saveAbbreviations = async (games: EspnGame[]) => {
  const byApiId = new Map<string, string>();
  for (const g of games) {
    if (g.homeTeamApiId && g.homeAbbr) byApiId.set(g.homeTeamApiId, g.homeAbbr);
    if (g.awayTeamApiId && g.awayAbbr) byApiId.set(g.awayTeamApiId, g.awayAbbr);
  }
  if (!byApiId.size) return;
  const teams = await prisma.footballTeam.findMany({
    where: { apiId: { in: [...byApiId.keys()] } },
    select: { id: true, apiId: true, abbreviation: true },
  });
  const changed = teams.filter((t) => t.abbreviation !== byApiId.get(t.apiId));
  if (changed.length) {
    await prisma.$transaction(
      changed.map((t) =>
        prisma.footballTeam.update({
          where: { id: t.id },
          data: { abbreviation: byApiId.get(t.apiId) },
        })
      )
    );
  }
};

/**
 * Pulls ESPN's scoreboard into the season's games and settles any that just
 * finished. Returns how many games changed and how many finished.
 */
export const syncLiveScores = async (
  season: Pick<Season, "id" | "year">
): Promise<{ updated: number; finished: number; settleError?: string }> => {
  const games = await fetchPostseasonScoreboard(season.year);
  const matchups = await prisma.footballMatchup.findMany({
    where: { seasonId: season.id },
    include: {
      homeTeam: { select: { apiId: true } },
      awayTeam: { select: { apiId: true } },
    },
  });

  await saveAbbreviations(games);

  const updates = [];
  const finishedIds: string[] = [];
  for (const matchup of matchups) {
    const game = matchEspnGame(matchup, games);
    if (!game) continue;
    const data = liveUpdateFor(matchup, game);
    if (!data) continue;
    if (data.completed && !matchup.completed) {
      finishedIds.push(matchup.id);
    }
    updates.push(
      prisma.footballMatchup.update({ where: { id: matchup.id }, data })
    );
  }
  if (updates.length) {
    await prisma.$transaction(updates);
  }

  let settleError: string | undefined;
  if (finishedIds.length) {
    try {
      await settlePicks(finishedIds);
    } catch (e) {
      // e.g. a game with no point values yet. Scores are saved either way;
      // the next sync settles once an admin fixes it.
      settleError = e instanceof Error ? e.message : String(e);
      console.error("Settling picks failed", e);
    }
  }
  return { updated: updates.length, finished: finishedIds.length, settleError };
};

/**
 * Called on page views: if a game is on (or about to be) and nobody has
 * fetched scores in the last minute, start fetching them. Returns without
 * waiting for ESPN. Never throws, and does nothing in tests.
 */
export const refreshLiveScoresIfStale = async (
  season: Pick<Season, "id" | "year">,
  now: Date = new Date()
): Promise<void> => {
  if (process.env.NODE_ENV === "test") return;
  try {
    const active = await prisma.footballMatchup.findFirst({
      where: {
        seasonId: season.id,
        completed: false,
        startDate: { lte: new Date(now.getTime() + KICKOFF_LEEWAY_MS) },
      },
      select: { id: true },
    });
    if (!active) return;

    // Claim the refresh atomically, so simultaneous views fetch once.
    const claimed = await prisma.season.updateMany({
      where: {
        id: season.id,
        OR: [
          { scoresCheckedAt: null },
          {
            scoresCheckedAt: { lt: new Date(now.getTime() - REFRESH_EVERY_MS) },
          },
        ],
      },
      data: { scoresCheckedAt: now },
    });
    if (!claimed.count) return;
    // Don't make this page view wait on ESPN: answer with what we have and
    // finish the sync in the background (Vercel keeps the function alive for
    // it). The next poll, a minute later at most, shows the new scores.
    waitUntil(
      syncLiveScores(season).catch((e) =>
        console.error("Live score refresh failed", e)
      )
    );
  } catch (e) {
    console.error("Live score refresh failed", e);
  }
};
