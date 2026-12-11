import { type FootballMatchup, type FootballTeam } from "@prisma/client";
import { prisma } from "server/db/client";
import {
  type BracketPicks,
  type BracketSlot,
  type Seeds,
  isBracketSlot,
  slotForMatchup,
} from "utils/bracket";
import { playoffRound } from "utils/playoff";
import { syncChampionship } from "./championship";
import { getSeason } from "./season";
import {
  type PicksDeadline,
  resolvePicksDeadline,
} from "server/picks-deadline";

export interface BracketState {
  seeds: Seeds;
  seededTeams: (FootballTeam & { seed: number })[];
  /** All 12 seeds are set, so the bracket can be filled out. */
  ready: boolean;
  lockAt: Date | null;
  locked: boolean;
  /** The season-wide picks deadline (bowls and bracket). */
  deadline: PicksDeadline;
  playoffMatchups: (FootballMatchup & { slot: BracketSlot | null })[];
}

/**
 * Seeds, lock time and the real playoff games (mapped to bracket slots).
 * The bracket locks at the season-wide picks deadline (see picks-deadline),
 * or the first playoff kickoff if that's somehow earlier.
 */
export const getBracketState = async (
  season: { id: string; year: number; bracketLocksAt: Date | null },
  now: Date = new Date()
): Promise<BracketState> => {
  const [seedRows, matchups] = await Promise.all([
    prisma.playoffSeed.findMany({
      where: { seasonId: season.id },
      include: { team: true },
      orderBy: { seed: "asc" },
    }),
    prisma.footballMatchup.findMany({
      where: { seasonId: season.id },
      orderBy: { startDate: "asc" },
    }),
  ]);
  const seeds: Seeds = Object.fromEntries(
    seedRows.map((s) => [s.seed, s.teamId])
  );
  const playoffMatchups = matchups
    .map((m) => ({ m, round: playoffRound(m) }))
    .filter(
      (x): x is { m: FootballMatchup; round: NonNullable<typeof x.round> } =>
        x.round !== null
    )
    .map(({ m, round }) => ({
      ...m,
      slot: slotForMatchup(round, m.homeTeamId, m.awayTeamId, seeds),
    }));

  const deadline = resolvePicksDeadline(season, matchups, now);
  const firstPlayoff = playoffMatchups[0]?.startDate ?? null;
  const lockAt =
    deadline.deadline && firstPlayoff
      ? deadline.deadline < firstPlayoff
        ? deadline.deadline
        : firstPlayoff
      : deadline.deadline ?? firstPlayoff;

  return {
    seeds,
    seededTeams: seedRows.map((s) => ({ ...s.team, seed: s.seed })),
    ready: seedRows.length === 12,
    lockAt,
    locked: lockAt !== null && now >= lockAt,
    deadline,
    playoffMatchups,
  };
};

export const getParticipantBracket = async (
  participantId: string,
  seasonId: string
): Promise<BracketPicks> => {
  const [rows, champion] = await Promise.all([
    prisma.participantBracketPick.findMany({
      where: { participantId, seasonId },
    }),
    prisma.participantChampionshipPick.findUnique({
      where: { participantId_seasonId: { participantId, seasonId } },
    }),
  ]);
  const picks: BracketPicks = {};
  for (const row of rows) {
    if (isBracketSlot(row.slot)) picks[row.slot] = row.teamId;
  }
  if (champion) picks.F = champion.teamId;
  return picks;
};

/**
 * Copies everyone's bracket picks onto the real playoff games as
 * ParticipantPicks, so the normal settle/scoring flow handles them. A pick
 * for a team that isn't in the real game scores 0, like a busted bracket.
 * Safe to run repeatedly: existing picks are left alone.
 */
export const syncPlayoffPicks = async () => {
  const season = await getSeason();
  const state = await getBracketState(season);
  if (!state.locked) {
    // Picks can still change; copying now could leave stale game picks.
    return {
      created: 0,
      championshipCreated: 0,
      skipped: "bracket not locked",
    };
  }
  let created = 0;

  for (const matchup of state.playoffMatchups) {
    if (!matchup.slot || matchup.slot === "F") continue;
    const bracketPicks = await prisma.participantBracketPick.findMany({
      where: { seasonId: season.id, slot: matchup.slot },
    });
    const existing = await prisma.participantPick.findMany({
      where: { matchupId: matchup.id },
      select: { participantId: true },
    });
    const has = new Set(existing.map((p) => p.participantId));
    const data = bracketPicks
      .filter((p) => !has.has(p.participantId))
      .map((p) => ({
        participantId: p.participantId,
        matchupId: matchup.id,
        seasonId: season.id,
        teamId: p.teamId,
      }));
    if (data.length) {
      const result = await prisma.participantPick.createMany({ data });
      created += result.count;
    }
  }

  // The final is the champion pick; syncChampionship copies it onto the game
  // an admin flagged as the championship.
  const hasTitleGame = state.playoffMatchups.some((m) => m.isChampionship);
  const championship = hasTitleGame ? await syncChampionship() : null;

  return {
    created,
    championshipCreated: championship?.createdPicks.count ?? 0,
    unmappedPlayoffGames: state.playoffMatchups
      .filter((m) => !m.slot)
      .map((m) => m.name),
  };
};
