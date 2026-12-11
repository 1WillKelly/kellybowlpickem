import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, router } from "../trpc";

/**
 * Standings groups (e.g. Dawgfathers): a saved set of people with their own
 * standings page. Admins add and remove members here.
 */
export const adminGroupsRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    const [groups, participants] = await Promise.all([
      ctx.prisma.standingsGroup.findMany({
        orderBy: { name: "asc" },
        include: {
          members: {
            include: {
              participant: { select: { id: true, name: true, email: true } },
            },
          },
        },
      }),
      ctx.prisma.participant.findMany({
        select: { id: true, name: true, email: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return {
      groups: groups.map((g) => ({
        id: g.id,
        slug: g.slug,
        name: g.name,
        members: g.members
          .map((m) => ({ ...m.participant, addedAt: m.createdAt }))
          .sort((a, b) => a.name.localeCompare(b.name)),
      })),
      participants,
    };
  }),

  addMember: adminProcedure
    .input(z.object({ groupId: z.string(), participantId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const participant = await ctx.prisma.participant.findUnique({
        where: { id: input.participantId },
        select: { id: true, name: true },
      });
      if (!participant) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That person isn't in the pool",
        });
      }
      await ctx.prisma.standingsGroupMember.upsert({
        where: {
          groupId_participantId: {
            groupId: input.groupId,
            participantId: input.participantId,
          },
        },
        create: {
          groupId: input.groupId,
          participantId: input.participantId,
          addedBy: ctx.session.user.email ?? null,
        },
        update: {},
      });
      return participant;
    }),

  removeMember: adminProcedure
    .input(z.object({ groupId: z.string(), participantId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.prisma.standingsGroupMember.deleteMany({
        where: { groupId: input.groupId, participantId: input.participantId },
      });
      return { ok: true };
    }),
});
