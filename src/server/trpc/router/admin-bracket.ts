import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { CFBDataSource } from "server/datasources/college-football-data-api";
import {
  getBracketState,
  getParticipantBracket,
  syncPlayoffPicks,
} from "server/sync/bracket";
import { getSeason } from "server/sync/season";
import { BRACKET_SLOTS, prunePicks, slotLabel } from "utils/bracket";
import {
  applyRoundPoints,
  getRoundPoints,
  quarterfinalSideJson,
} from "server/round-points";
import { adminProcedure, router } from "../trpc";

export const adminBracketRouter = router({
  state: adminProcedure.query(async ({ ctx }) => {
    const season = await getSeason();
    const state = await getBracketState(season);
    const firstPlayoffKickoff = state.playoffMatchups[0]?.startDate ?? null;
    const firstGame = await ctx.prisma.footballMatchup.findFirst({
      where: { seasonId: season.id },
      orderBy: { startDate: "asc" },
      select: { name: true, startDate: true },
    });

    const participants = await ctx.prisma.participant.findMany({
      select: { id: true },
    });
    const [bracketCounts, championCount] = await Promise.all([
      ctx.prisma.participantBracketPick.groupBy({
        by: ["participantId"],
        where: { seasonId: season.id },
        _count: { _all: true },
      }),
      ctx.prisma.participantChampionshipPick.count({
        where: { seasonId: season.id },
      }),
    ]);
    const complete = bracketCounts.filter(
      (c) => c._count._all >= BRACKET_SLOTS.length - 1
    ).length;

    const teams = await ctx.prisma.footballTeam.findMany({
      where: {
        id: {
          in: state.playoffMatchups.flatMap((m) => [
            m.homeTeamId,
            m.awayTeamId,
          ]),
        },
      },
    });
    const teamName = (id: string) =>
      teams.find((t) => t.id === id)?.name ?? "Unknown team";

    return {
      season: { displayName: season.displayName },
      seeds: state.seededTeams,
      ready: state.ready,
      lockAt: state.lockAt,
      locked: state.locked,
      explicitLockAt: season.bracketLocksAt,
      baseDeadline: state.deadline.baseDeadline,
      lateEntryHours: state.deadline.lateEntryHours,
      deadline: state.deadline.deadline,
      deadlineSource: state.deadline.source,
      deadlineLocked: state.deadline.locked,
      firstGame,
      firstPlayoffKickoff,
      roundPoints: getRoundPoints(season),
      roundPointsCustom:
        season.quarterfinalSidePoints !== null ||
        season.semifinalPoints !== null,
      playoffGames: state.playoffMatchups.map((m) => ({
        id: m.id,
        name: m.name,
        startDate: m.startDate,
        slot: m.slot,
        slotLabel: m.slot ? slotLabel(m.slot) : null,
        teams: `${teamName(m.awayTeamId)} vs ${teamName(m.homeTeamId)}`,
        isChampionship: m.isChampionship,
      })),
      participation: {
        participants: participants.length,
        startedBrackets: bracketCounts.length,
        completeBrackets: complete,
        champions: championCount,
      },
    };
  }),

  /**
   * Teams that can be seeded: every FBS team from CollegeFootballData, plus
   * teams already in the database (covers missing API keys / local dev).
   */
  teamOptions: adminProcedure.query(async ({ ctx }) => {
    const dbTeams = await ctx.prisma.footballTeam.findMany({
      orderBy: { name: "asc" },
    });
    let cfbdError: string | null = null;
    let cfbdTeams: {
      apiId: string;
      name: string;
      logo: string | null;
      conference: string | null;
    }[] = [];
    try {
      const teams = await new CFBDataSource().bowlTeams();
      if (!Array.isArray(teams)) throw new Error("Unexpected response");
      cfbdTeams = teams.map((t) => ({
        apiId: t.id.toString(),
        name: t.school,
        logo: t.logos?.[0] ?? null,
        conference:
          (t as unknown as { conference?: string }).conference ?? null,
      }));
    } catch (e) {
      cfbdError =
        e instanceof Error ? e.message : "CollegeFootballData unavailable";
    }

    const byApiId = new Map(cfbdTeams.map((t) => [t.apiId, t]));
    for (const t of dbTeams) {
      if (!byApiId.has(t.apiId)) {
        byApiId.set(t.apiId, {
          apiId: t.apiId,
          name: t.name,
          logo: t.logo,
          conference: t.conference,
        });
      }
    }
    return {
      teams: [...byApiId.values()].sort((a, b) => a.name.localeCompare(b.name)),
      cfbdError,
    };
  }),

  /**
   * Replace the 12 seeds. Bracket picks that are no longer possible (because
   * a team was swapped out) are cleared, and the count is returned.
   */
  saveSeeds: adminProcedure
    .input(
      z.object({
        seeds: z
          .object({
            seed: z.number().int().min(1).max(12),
            apiId: z.string().min(1),
            name: z.string().min(1),
            logo: z.string().nullable().optional(),
            conference: z.string().nullable().optional(),
          })
          .array()
          .length(12),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const seedNumbers = new Set(input.seeds.map((s) => s.seed));
      const apiIds = new Set(input.seeds.map((s) => s.apiId));
      if (seedNumbers.size !== 12 || apiIds.size !== 12) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Each seed 1-12 needs a different team",
        });
      }
      const season = await getSeason();
      const teams = await Promise.all(
        input.seeds.map((s) =>
          ctx.prisma.footballTeam.upsert({
            where: { apiId: s.apiId },
            create: {
              apiId: s.apiId,
              name: s.name,
              logo: s.logo ?? null,
              conference: s.conference ?? null,
            },
            update: {},
          })
        )
      );

      await ctx.prisma.$transaction([
        ctx.prisma.playoffSeed.deleteMany({ where: { seasonId: season.id } }),
        ctx.prisma.playoffSeed.createMany({
          data: input.seeds.map((s, i) => ({
            seasonId: season.id,
            seed: s.seed,
            teamId: teams[i]?.id ?? "",
          })),
        }),
      ]);

      // Clear picks that no longer fit the new seeding.
      const state = await getBracketState(season);
      const participants = await ctx.prisma.participant.findMany({
        where: {
          OR: [
            { bracketPicks: { some: { seasonId: season.id } } },
            { championshipPick: { some: { seasonId: season.id } } },
          ],
        },
        select: { id: true },
      });
      let cleared = 0;
      for (const { id } of participants) {
        const picks = await getParticipantBracket(id, season.id);
        const { removed } = prunePicks(state.seeds, picks);
        if (!removed.length) continue;
        cleared += removed.length;
        await ctx.prisma.participantBracketPick.deleteMany({
          where: {
            participantId: id,
            seasonId: season.id,
            slot: { in: removed },
          },
        });
        if (removed.includes("F")) {
          await ctx.prisma.participantChampionshipPick.deleteMany({
            where: { participantId: id, seasonId: season.id },
          });
        }
      }
      return { clearedPicks: cleared };
    }),

  setLockTime: adminProcedure
    .input(z.object({ lockAt: z.date().nullable() }))
    .mutation(async ({ ctx, input }) => {
      const season = await getSeason();
      await ctx.prisma.season.update({
        where: { id: season.id },
        data: { bracketLocksAt: input.lockAt },
      });
      return { ok: true };
    }),

  setLateEntryHours: adminProcedure
    .input(z.object({ hours: z.number().int().min(0).max(168) }))
    .mutation(async ({ ctx, input }) => {
      const season = await getSeason();
      await ctx.prisma.season.update({
        where: { id: season.id },
        data: { lateEntryHours: input.hours },
      });
      return { ok: true };
    }),

  setRoundPoints: adminProcedure
    .input(
      z.object({
        quarterfinals: z
          .object({
            byeSeed: z.number().int().min(1).max(4),
            bye: z.number().min(0).max(1000),
            challenger: z.number().min(0).max(1000),
          })
          .array()
          .length(4),
        semifinal: z.number().min(0).max(1000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const season = await getSeason();
      const updated = await ctx.prisma.season.update({
        where: { id: season.id },
        data: {
          quarterfinalSidePoints: quarterfinalSideJson(input.quarterfinals),
          semifinalPoints: input.semifinal,
        },
      });
      // Games already loaded follow the new values
      const gamesUpdated = await applyRoundPoints(updated);
      return { gamesUpdated };
    }),

  syncPlayoffPicks: adminProcedure.mutation(async () => {
    return await syncPlayoffPicks();
  }),
});
