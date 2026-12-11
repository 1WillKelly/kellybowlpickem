import { type PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  attentionItems,
  BRACKET_PICKS_TOTAL,
  bracketPickResult,
  bracketSlotWinners,
  BRACKET_SLOT_ORDER,
  entryProgress,
  gameLocksAt,
  PLACEHOLDER_API_PREFIX,
  pickDistribution,
  SEEDS_REQUIRED,
  splitGames,
  statusCounts,
  type PickResult,
} from "server/admin/stats";
import { CHAMPIONSHIP_POINT_VALUE } from "server/constants/point-constants";
import { createEntryToken } from "server/entry-token";
import { resolvePicksDeadline } from "server/picks-deadline";
import { getSeason } from "server/sync/season";
import {
  BRACKET,
  BRACKET_ROUNDS,
  slotLabel,
  type BracketSlot,
  type Seeds,
} from "utils/bracket";
import { router, adminProcedure } from "../trpc";

const teamSelect = { id: true, name: true, logo: true, apiId: true } as const;

/** Everything the admin dashboard pages need for the current season. */
const loadSeasonData = async (prisma: PrismaClient) => {
  const season = await getSeason();
  const [matchups, seedRows, participants] = await Promise.all([
    prisma.footballMatchup.findMany({
      where: { seasonId: season.id },
      orderBy: { startDate: "asc" },
      include: {
        homeTeam: { select: teamSelect },
        awayTeam: { select: teamSelect },
      },
    }),
    prisma.playoffSeed.findMany({
      where: { seasonId: season.id },
      orderBy: { seed: "asc" },
      include: { team: { select: teamSelect } },
    }),
    prisma.participant.findMany({
      orderBy: { name: "asc" },
      include: {
        teamMembership: { include: { team: true } },
        seasonScores: { where: { seasonId: season.id } },
        picks: {
          where: { seasonId: season.id },
          select: {
            matchupId: true,
            teamId: true,
            settled: true,
            correct: true,
            settledPoints: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        bracketPicks: {
          where: { seasonId: season.id },
          select: { slot: true, teamId: true, updatedAt: true },
        },
        championshipPick: {
          where: { seasonId: season.id },
          select: { teamId: true, updatedAt: true },
        },
      },
    }),
  ]);

  const { bowlGames, playoffGames } = splitGames(matchups);
  const seeds: Seeds = Object.fromEntries(
    seedRows.map((s) => [s.seed, s.teamId])
  );
  const now = new Date();
  // One deadline for every pick (bowls and the whole bracket).
  const deadline = resolvePicksDeadline(season, matchups, now);
  const bracketAvailable = seedRows.length >= SEEDS_REQUIRED;
  const bowlIds = new Set(bowlGames.map((g) => g.id));

  const teams = new Map<
    string,
    { id: string; name: string; logo: string | null; apiId: string }
  >();
  for (const m of matchups) {
    teams.set(m.homeTeam.id, m.homeTeam);
    teams.set(m.awayTeam.id, m.awayTeam);
  }
  for (const s of seedRows) teams.set(s.team.id, s.team);

  const entries = participants.map((p) => {
    const bowlPicks = p.picks.filter((pick) => bowlIds.has(pick.matchupId));
    const champion = p.championshipPick[0] ?? null;
    const progress = entryProgress(
      {
        pickedMatchupIds: new Set(bowlPicks.map((pick) => pick.matchupId)),
        bracketSlots: new Set(p.bracketPicks.map((b) => b.slot)),
        hasChampion: champion !== null,
      },
      {
        bowlGames,
        picksDeadline: deadline.deadline,
        bracketAvailable,
        now,
      }
    );
    const activityDates = [
      ...p.picks.map((pick) => pick.updatedAt),
      ...p.bracketPicks.map((b) => b.updatedAt),
      ...(champion ? [champion.updatedAt] : []),
    ];
    const lastActivity = activityDates.reduce<Date | null>(
      (max, d) => (max === null || d > max ? d : max),
      null
    );
    const score = p.seasonScores[0] ?? null;
    return {
      participant: p,
      bowlPicks,
      champion,
      progress,
      lastActivity,
      score,
    };
  });

  // Teams that only appear in picks (e.g. stale bracket picks) still need names.
  const missingTeamIds = new Set<string>();
  for (const e of entries) {
    for (const b of e.participant.bracketPicks) {
      if (!teams.has(b.teamId)) missingTeamIds.add(b.teamId);
    }
    if (e.champion && !teams.has(e.champion.teamId)) {
      missingTeamIds.add(e.champion.teamId);
    }
  }
  if (missingTeamIds.size > 0) {
    const extra = await prisma.footballTeam.findMany({
      where: { id: { in: [...missingTeamIds] } },
      select: teamSelect,
    });
    for (const t of extra) teams.set(t.id, t);
  }

  return {
    season,
    now,
    matchups,
    bowlGames,
    playoffGames,
    seedRows,
    seeds,
    deadline,
    bracketAvailable,
    entries,
    teams,
    slotWinners: bracketSlotWinners(playoffGames, seeds),
  };
};

type SeasonData = Awaited<ReturnType<typeof loadSeasonData>>;

const entrySummary = (e: SeasonData["entries"][number], data: SeasonData) => ({
  id: e.participant.id,
  name: e.participant.name,
  email: e.participant.email,
  createdAt: e.participant.createdAt,
  team: e.participant.teamMembership?.team.name ?? null,
  progress: e.progress,
  champion: e.champion ? data.teams.get(e.champion.teamId) ?? null : null,
  lastActivity: e.lastActivity,
  points: e.score?.points ?? null,
  possiblePoints: e.score?.possiblePoints ?? null,
});

const pointValueFor = (
  game: SeasonData["bowlGames"][number],
  teamId: string
): number | null =>
  teamId === game.homeTeamId ? game.homePointValue : game.awayPointValue;

export const adminDashboardRouter = router({
  overview: adminProcedure.query(async ({ ctx }) => {
    const data = await loadSeasonData(ctx.prisma);
    const { now } = data;
    const counts = statusCounts(data.entries.map((e) => e.progress));

    const nextGame =
      data.matchups.find((g) => g.startDate.getTime() > now.getTime()) ?? null;
    const openBowlGames = data.bowlGames.filter(
      (g) => gameLocksAt(g, data.deadline.deadline).getTime() > now.getTime()
    ).length;

    const attention = attentionItems({
      gamesTotal: data.matchups.length,
      gamesMissingPoints: data.matchups.filter(
        (g) =>
          !g.isChampionship &&
          (g.homePointValue === null || g.awayPointValue === null)
      ).length,
      placeholderGames: data.matchups.filter((g) =>
        g.apiId.startsWith(PLACEHOLDER_API_PREFIX)
      ).length,
      seedCount: data.seedRows.length,
      picksDeadline: data.deadline.deadline,
      entriesMissingSoon: data.entries.filter((e) => e.progress.missingSoon > 0)
        .length,
      notStarted: counts.notStarted,
      now,
    });

    const championDistribution = pickDistribution(
      data.entries.map((e) => e.champion?.teamId)
    ).map((d) => ({ ...d, team: data.teams.get(d.teamId) ?? null }));

    // Latest pick activity across everyone.
    const nameById = new Map(
      data.entries.map((e) => [e.participant.id, e.participant.name])
    );
    const gameById = new Map(data.matchups.map((g) => [g.id, g]));
    const activity: {
      key: string;
      participantId: string;
      participantName: string;
      kind: "bowl" | "bracket" | "champion";
      label: string;
      teamId: string;
      changed: boolean;
      at: Date;
    }[] = [];
    for (const e of data.entries) {
      const p = e.participant;
      for (const pick of p.picks) {
        const game = gameById.get(pick.matchupId);
        if (!game) continue;
        activity.push({
          key: `g-${p.id}-${pick.matchupId}`,
          participantId: p.id,
          participantName: p.name,
          kind: "bowl",
          label: game.name ?? "Bowl game",
          teamId: pick.teamId,
          changed: pick.updatedAt.getTime() - pick.createdAt.getTime() > 1000,
          at: pick.updatedAt,
        });
      }
      for (const b of p.bracketPicks) {
        activity.push({
          key: `b-${p.id}-${b.slot}`,
          participantId: p.id,
          participantName: p.name,
          kind: "bracket",
          label: `Bracket · ${slotLabel(b.slot as BracketSlot)}`,
          teamId: b.teamId,
          changed: false,
          at: b.updatedAt,
        });
      }
      if (e.champion) {
        activity.push({
          key: `c-${p.id}`,
          participantId: p.id,
          participantName: p.name,
          kind: "champion",
          label: "National champion",
          teamId: e.champion.teamId,
          changed: false,
          at: e.champion.updatedAt,
        });
      }
    }
    const recentActivity = activity
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 12)
      .map((a) => ({
        ...a,
        participantName: nameById.get(a.participantId) ?? a.participantName,
        team: data.teams.get(a.teamId) ?? null,
      }));

    return {
      season: {
        displayName: data.season.displayName,
        year: data.season.year,
      },
      now,
      counts,
      games: {
        total: data.matchups.length,
        bowl: data.bowlGames.length,
        playoff: data.playoffGames.length,
        openBowl: openBowlGames,
        completed: data.matchups.filter((g) => g.completed).length,
      },
      nextGame: nextGame
        ? {
            id: nextGame.id,
            name: nextGame.name,
            startDate: nextGame.startDate,
            tvChannel: nextGame.tvChannel,
            homeTeam: nextGame.homeTeam,
            awayTeam: nextGame.awayTeam,
          }
        : null,
      deadline: {
        at: data.deadline.deadline,
        source: data.deadline.source,
        locked: data.deadline.locked,
      },
      bracket: {
        seedCount: data.seedRows.length,
        seedsRequired: SEEDS_REQUIRED,
        available: data.bracketAvailable,
      },
      attention,
      championDistribution,
      championPicks: data.entries.filter((e) => e.champion).length,
      recentActivity,
    };
  }),

  entries: adminProcedure.query(async ({ ctx }) => {
    const data = await loadSeasonData(ctx.prisma);
    return {
      season: { displayName: data.season.displayName },
      bowlTotal: data.bowlGames.length,
      bracketTotal: BRACKET_PICKS_TOTAL,
      bracketAvailable: data.bracketAvailable,
      deadline: data.deadline.deadline,
      deadlineLocked: data.deadline.locked,
      entries: data.entries.map((e) => entrySummary(e, data)),
    };
  }),

  participant: adminProcedure
    .input(z.object({ participantId: z.string() }))
    .query(async ({ ctx, input }) => {
      const data = await loadSeasonData(ctx.prisma);
      const entry = data.entries.find(
        (e) => e.participant.id === input.participantId
      );
      if (!entry) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That entry doesn't exist (it may have been deleted).",
        });
      }
      const { now } = data;
      const pickByGame = new Map(entry.bowlPicks.map((p) => [p.matchupId, p]));
      const seedByTeam = new Map(data.seedRows.map((s) => [s.teamId, s.seed]));
      const bracketBySlot = new Map(
        entry.participant.bracketPicks.map((b) => [b.slot, b])
      );
      const teamWithSeed = (teamId: string | undefined | null) => {
        if (!teamId) return null;
        const team = data.teams.get(teamId);
        return team ? { ...team, seed: seedByTeam.get(teamId) ?? null } : null;
      };

      const bowlPicks = data.bowlGames.map((game) => {
        const pick = pickByGame.get(game.id) ?? null;
        const locksAt = gameLocksAt(game, data.deadline.deadline);
        const locked = locksAt.getTime() <= now.getTime();
        let status:
          | "open"
          | "locked"
          | "unsettled"
          | "correct"
          | "incorrect"
          | "missed" = locked ? "locked" : "open";
        if (pick?.settled) {
          status = pick.correct ? "correct" : "incorrect";
        } else if (!pick && locked) {
          status = "missed";
        } else if (pick && game.completed) {
          // Final score is in but picks haven't been settled (Sync scores).
          status = "unsettled";
        }
        return {
          game: {
            id: game.id,
            name: game.name,
            startDate: game.startDate,
            completed: game.completed,
            homeTeam: game.homeTeam,
            awayTeam: game.awayTeam,
            homeScore: game.homeScore,
            awayScore: game.awayScore,
            homePointValue: game.homePointValue,
            awayPointValue: game.awayPointValue,
          },
          pick: pick
            ? {
                team: data.teams.get(pick.teamId) ?? null,
                pointValue: pointValueFor(game, pick.teamId),
                settledPoints: pick.settledPoints,
                updatedAt: pick.updatedAt,
              }
            : null,
          locksAt,
          status,
        };
      });

      const bracketRounds = BRACKET_ROUNDS.map(({ round, label }) => ({
        round,
        label,
        slots: BRACKET.filter((b) => b.round === round).map(({ slot }) => {
          const teamId =
            slot === "F"
              ? entry.champion?.teamId
              : bracketBySlot.get(slot)?.teamId;
          const updatedAt =
            slot === "F"
              ? entry.champion?.updatedAt
              : bracketBySlot.get(slot)?.updatedAt;
          const result: PickResult = bracketPickResult(
            slot,
            teamId,
            data.slotWinners
          );
          return {
            slot,
            label: slotLabel(slot),
            team: teamWithSeed(teamId),
            updatedAt: updatedAt ?? null,
            result,
            points: slot === "F" ? CHAMPIONSHIP_POINT_VALUE : null,
          };
        }),
      }));

      return {
        ...entrySummary(entry, data),
        season: { displayName: data.season.displayName },
        bracketAvailable: data.bracketAvailable,
        deadline: data.deadline.deadline,
        deadlineLocked: data.deadline.locked,
        bowlPicks,
        bracketRounds,
      };
    }),

  picksGrid: adminProcedure.query(async ({ ctx }) => {
    const data = await loadSeasonData(ctx.prisma);
    const columns = [
      ...data.bowlGames.map((g) => ({
        key: `g:${g.id}`,
        group: "bowl" as const,
        label: g.name ?? "Bowl game",
        startDate: g.startDate as Date | null,
      })),
      ...BRACKET_SLOT_ORDER.map((slot) => ({
        key: `b:${slot}`,
        group: (slot === "F" ? "champion" : "bracket") as
          | "bracket"
          | "champion",
        label: slot === "F" ? "Champion" : slotLabel(slot),
        startDate: null as Date | null,
      })),
    ];

    type Cell = { teamId: string; result: PickResult };
    const rows = data.entries.map((e) => {
      const cells: Record<string, Cell> = {};
      for (const pick of e.bowlPicks) {
        cells[`g:${pick.matchupId}`] = {
          teamId: pick.teamId,
          result: pick.settled
            ? pick.correct
              ? "correct"
              : "incorrect"
            : null,
        };
      }
      for (const b of e.participant.bracketPicks) {
        const slot = b.slot as BracketSlot;
        cells[`b:${slot}`] = {
          teamId: b.teamId,
          result: bracketPickResult(slot, b.teamId, data.slotWinners),
        };
      }
      if (e.champion) {
        cells["b:F"] = {
          teamId: e.champion.teamId,
          result: bracketPickResult("F", e.champion.teamId, data.slotWinners),
        };
      }
      return {
        id: e.participant.id,
        name: e.participant.name,
        email: e.participant.email,
        status: e.progress.status,
        cells,
      };
    });

    const leaders = Object.fromEntries(
      columns.map((c) => {
        const dist = pickDistribution(rows.map((r) => r.cells[c.key]?.teamId));
        const top = dist[0];
        const picks = dist.reduce((sum, d) => sum + d.count, 0);
        return [
          c.key,
          top ? { teamId: top.teamId, pct: top.pct, picks } : null,
        ];
      })
    );

    return {
      season: { displayName: data.season.displayName },
      columns,
      rows,
      leaders,
      teams: Object.fromEntries(data.teams),
    };
  }),

  /** A token that lets an admin open /play as this participant. */
  entryToken: adminProcedure
    .input(z.object({ participantId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const participant = await ctx.prisma.participant.findUnique({
        where: { id: input.participantId },
        select: { id: true },
      });
      if (!participant) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That entry doesn't exist (it may have been deleted).",
        });
      }
      return { token: createEntryToken(participant.id) };
    }),
});
