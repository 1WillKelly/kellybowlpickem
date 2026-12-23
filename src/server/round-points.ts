import { type Prisma, type Season } from "@prisma/client";
import {
  DEFAULT_SEMIFINAL_POINTS,
  quarterfinalDefaults,
} from "server/constants/point-constants";
import { prisma } from "server/db/client";
import { BRACKET, type BracketSlot, type Seeds } from "utils/bracket";
import { playoffRound } from "utils/playoff";

export type QuarterfinalSlot = "QF1" | "QF2" | "QF3" | "QF4";

export interface QuarterfinalPoints {
  slot: QuarterfinalSlot;
  /** The seed with a bye into this game (1-4). */
  byeSeed: number;
  /** Points for picking the bye team to win it. */
  bye: number;
  /** Points for picking the first-round winner to win it. */
  challenger: number;
}

export interface RoundPoints {
  quarterfinals: QuarterfinalPoints[];
  semifinal: number;
}

type PointsSeason = Pick<Season, "semifinalPoints" | "quarterfinalSidePoints">;

const QUARTERFINALS = BRACKET.filter((d) => d.round === "quarterfinal").map(
  (d) => {
    const src = d.sources[0];
    return {
      slot: d.slot as QuarterfinalSlot,
      byeSeed: "seed" in src ? src.seed : 0,
    };
  }
);

const num = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : null;

export const getRoundPoints = (season: PointsSeason): RoundPoints => {
  const saved = (season.quarterfinalSidePoints ?? {}) as Record<
    string,
    { bye?: unknown; challenger?: unknown } | undefined
  >;
  return {
    quarterfinals: QUARTERFINALS.map(({ slot, byeSeed }) => {
      const d = quarterfinalDefaults(byeSeed);
      const s = saved[String(byeSeed)];
      return {
        slot,
        byeSeed,
        bye: num(s?.bye) ?? d.bye,
        challenger: num(s?.challenger) ?? d.challenger,
      };
    }),
    semifinal: season.semifinalPoints ?? DEFAULT_SEMIFINAL_POINTS,
  };
};

/** What the admin saves: per-bye-seed quarterfinal points. */
export const quarterfinalSideJson = (
  quarterfinals: { byeSeed: number; bye: number; challenger: number }[]
): Prisma.InputJsonValue =>
  Object.fromEntries(
    quarterfinals.map((q) => [
      String(q.byeSeed),
      { bye: q.bye, challenger: q.challenger },
    ])
  );

/**
 * Points for picking `teamId` to win a later-round slot, or null for slots
 * these settings don't cover (first round, final).
 */
export const roundPointsFor = (
  points: RoundPoints,
  slot: BracketSlot,
  teamId: string,
  seeds: Seeds
): number | null => {
  if (slot.startsWith("SF")) return points.semifinal;
  const q = points.quarterfinals.find((x) => x.slot === slot);
  if (!q) return null;
  return seeds[q.byeSeed] === teamId ? q.bye : q.challenger;
};

/**
 * Gives quarterfinal and semifinal games their points from these settings,
 * which are the one place they're set: the bye team's side and the other
 * side of each quarterfinal, and the flat semifinal value. Returns how many
 * games changed.
 */
export const applyRoundPoints = async (
  season: Pick<Season, "id"> & PointsSeason
): Promise<number> => {
  const points = getRoundPoints(season);
  const [games, seedRows] = await Promise.all([
    prisma.footballMatchup.findMany({
      where: { seasonId: season.id },
      select: {
        id: true,
        name: true,
        isChampionship: true,
        homeTeamId: true,
        awayTeamId: true,
        homePointValue: true,
        awayPointValue: true,
      },
    }),
    prisma.playoffSeed.findMany({
      where: { seasonId: season.id },
      select: { seed: true, teamId: true },
    }),
  ]);
  const seeds: Seeds = Object.fromEntries(
    seedRows.map((s) => [s.seed, s.teamId])
  );
  const byeSeedOf = new Map(seedRows.map((s) => [s.teamId, s.seed]));
  const updates = [];
  for (const g of games) {
    const round = playoffRound(g);
    let home: number;
    let away: number;
    if (round === "semifinal") {
      home = away = points.semifinal;
    } else if (round === "quarterfinal") {
      // Which quarterfinal: the one whose bye team is playing in it.
      const homeSeed = byeSeedOf.get(g.homeTeamId);
      const awaySeed = byeSeedOf.get(g.awayTeamId);
      const q = points.quarterfinals.find(
        (x) => x.byeSeed === homeSeed || x.byeSeed === awaySeed
      );
      if (!q) continue; // seeds not set yet: nothing to go on
      const slot = q.slot;
      home = roundPointsFor(points, slot, g.homeTeamId, seeds) ?? q.challenger;
      away = roundPointsFor(points, slot, g.awayTeamId, seeds) ?? q.challenger;
    } else {
      continue;
    }
    if (g.homePointValue === home && g.awayPointValue === away) continue;
    updates.push(
      prisma.footballMatchup.update({
        where: { id: g.id },
        data: { homePointValue: home, awayPointValue: away },
      })
    );
  }
  if (updates.length) await prisma.$transaction(updates);
  return updates.length;
};
