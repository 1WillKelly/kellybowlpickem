import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { router, publicProcedure } from "../trpc";

/** Public: who's in a standings group like /dawgfathers (ids and name only). */
export const groupsRouter = router({
  bySlug: publicProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const group = await ctx.prisma.standingsGroup.findUnique({
        where: { slug: input.slug },
        include: { members: { select: { participantId: true } } },
      });
      if (!group) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Group not found" });
      }
      return {
        name: group.name,
        participantIds: group.members.map((m) => m.participantId),
      };
    }),
});
