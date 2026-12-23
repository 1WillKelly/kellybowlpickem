import { type Season } from "@prisma/client";
import { CHAMPIONSHIP_POINT_VALUE } from "server/constants/point-constants";
import { prisma } from "server/db/client";
import { getRoundPoints } from "server/round-points";
import { getBracketState } from "server/sync/bracket";
import { type BracketPicks, isBracketSlot } from "utils/bracket";
import {
  type SimGame,
  type SimInput,
  type SimParticipant,
  type SimPlayoffGame,
} from "./simulate";

/** People playing this season: anyone with a pick in it (like the standings). */
export const seasonParticipants = (seasonId: string) =>
  prisma.participant.findMany({
    where: {
      OR: [
        { picks: { some: { matchup: { seasonId } } } },
        { bracketPicks: { some: { seasonId } } },
        { championshipPick: { some: { seasonId } } },
      ],
    },
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  });

/** Reads everything the odds simulation needs for a season. */
export const loadSimInput = async (
  season: Pick<
    Season,
    | "id"
    | "year"
    | "bracketLocksAt"
    | "semifinalPoints"
    | "quarterfinalSidePoints"
  >
): Promise<SimInput> => {
  const [state, matchups, people, picks, bracketRows, champions] =
    await Promise.all([
      getBracketState(season),
      prisma.footballMatchup.findMany({
        where: { seasonId: season.id },
        include: {
          homeTeam: { select: { name: true } },
          awayTeam: { select: { name: true } },
        },
        orderBy: { startDate: "asc" },
      }),
      seasonParticipants(season.id),
      prisma.participantPick.findMany({
        where: { seasonId: season.id },
        select: { participantId: true, matchupId: true, teamId: true },
      }),
      prisma.participantBracketPick.findMany({
        where: { seasonId: season.id },
        select: { participantId: true, slot: true, teamId: true },
      }),
      prisma.participantChampionshipPick.findMany({
        where: { seasonId: season.id },
        select: { participantId: true, teamId: true },
      }),
    ]);

  const slotOf = new Map(
    state.playoffMatchups
      .filter((m) => m.slot)
      .map((m) => [m.id, m.slot] as const)
  );
  const teamNames: Record<string, string> = {};
  for (const t of state.seededTeams) teamNames[t.id] = t.name;

  const toSim = (m: typeof matchups[number]): SimGame => {
    teamNames[m.homeTeamId] = m.homeTeam.name;
    teamNames[m.awayTeamId] = m.awayTeam.name;
    return {
      id: m.id,
      name: m.name ?? `${m.awayTeam.name} vs ${m.homeTeam.name}`,
      homeTeamId: m.homeTeamId,
      awayTeamId: m.awayTeamId,
      homeTeamName: m.homeTeam.name,
      awayTeamName: m.awayTeam.name,
      completed: m.completed,
      homeScore: m.homeScore,
      awayScore: m.awayScore,
      homeSpread: m.homeSpread,
      overUnder: m.overUnder,
      liveState: m.liveState,
      liveDetail: m.liveDetail,
      homePointValue: m.homePointValue,
      awayPointValue: m.awayPointValue,
      startDate: m.startDate,
    };
  };

  const games: SimGame[] = [];
  const playoffGames: SimPlayoffGame[] = [];
  for (const m of matchups) {
    const slot = slotOf.get(m.id);
    if (slot) playoffGames.push({ ...toSim(m), slot });
    else games.push(toSim(m));
  }

  const byPerson = new Map<string, SimParticipant>(
    people.map((p) => [p.id, { ...p, picks: {}, bracket: {} as BracketPicks }])
  );
  for (const pick of picks) {
    // Picks on bracket games come from the bracket itself.
    if (slotOf.has(pick.matchupId)) continue;
    const p = byPerson.get(pick.participantId);
    if (p) p.picks[pick.matchupId] = pick.teamId;
  }
  for (const row of bracketRows) {
    const p = byPerson.get(row.participantId);
    if (p && isBracketSlot(row.slot)) p.bracket[row.slot] = row.teamId;
  }
  for (const c of champions) {
    const p = byPerson.get(c.participantId);
    if (p) p.bracket.F = c.teamId;
  }

  const round = getRoundPoints(season);
  return {
    games,
    playoffGames,
    seeds: state.seeds,
    teamNames,
    slotFallbackPoints: {
      quarterfinal:
        round.quarterfinals.reduce((a, q) => a + q.challenger, 0) /
        Math.max(1, round.quarterfinals.length),
      quarterfinalSides: Object.fromEntries(
        round.quarterfinals.map((q) => [
          q.slot,
          {
            byeTeamId: state.seeds[q.byeSeed],
            bye: q.bye,
            challenger: q.challenger,
          },
        ])
      ),
      semifinal: round.semifinal,
      final: CHAMPIONSHIP_POINT_VALUE,
    },
    participants: [...byPerson.values()],
  };
};
