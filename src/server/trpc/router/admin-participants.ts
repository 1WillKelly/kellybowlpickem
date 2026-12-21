import { TRPCError } from "@trpc/server";
import { normalizeEmail } from "server/entry-token";
import { getSeason } from "server/sync/season";
import { z } from "zod";
import { router, adminProcedure } from "../trpc";

export const adminParticipantsRouter = router({
  participants: adminProcedure.query(async ({ ctx }) => {
    const season = await getSeason();
    const participants = await ctx.prisma.participant.findMany({
      include: {
        teamMembership: {
          include: {
            team: true,
          },
        },
        seasonScores: {
          where: { seasonId: season.id },
        },
        picks: {
          where: { seasonId: season.id },
          select: { id: true },
        },
        championshipPick: {
          where: { seasonId: season.id },
          select: { id: true },
        },
      },
    });

    return {
      participants,
    };
  }),

  upsertParticipant: adminProcedure
    .input(
      z.object({
        participantId: z.string().optional(),
        name: z.string().trim().min(1, "Enter a name"),
        email: z.string().trim().email("Enter a valid email address"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const data = { name: input.name, email: normalizeEmail(input.email) };
      // Emails are matched case-insensitively at sign-in, so check the same way.
      const clash = await ctx.prisma.participant.findFirst({
        where: {
          email: { equals: data.email, mode: "insensitive" },
          ...(input.participantId ? { id: { not: input.participantId } } : {}),
        },
        select: { name: true },
      });
      if (clash) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `${data.email} is already used by ${clash.name}.`,
        });
      }
      if (input.participantId) {
        return await ctx.prisma.participant.update({
          where: {
            id: input.participantId,
          },
          data,
        });
      }
      return await ctx.prisma.participant.create({
        data,
      });
    }),

  deleteParticipant: adminProcedure
    .input(
      z.object({
        participantId: z.string(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      return await ctx.prisma.participant.delete({
        where: {
          id: input.participantId,
        },
      });
    }),
});
