import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  devAllowsAnyAdmin,
  envAdminEmails,
  normalizeAdminEmail,
} from "server/admin/access";
import { router, adminProcedure } from "../trpc";

export const adminAdminsRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    const envEmails = envAdminEmails();
    const dbAdmins = await ctx.prisma.adminUser.findMany({
      orderBy: { createdAt: "asc" },
    });
    const me = ctx.session.user.email
      ? normalizeAdminEmail(ctx.session.user.email)
      : null;

    const admins = [
      ...envEmails.map((email) => ({
        id: `env:${email}`,
        email,
        source: "environment" as const,
        addedBy: null as string | null,
        createdAt: null as Date | null,
        removable: false,
        isYou: email === me,
      })),
      ...dbAdmins
        .filter((a) => !envEmails.includes(normalizeAdminEmail(a.email)))
        .map((a) => ({
          id: a.id,
          email: a.email,
          source: "database" as const,
          addedBy: a.addedBy,
          createdAt: a.createdAt as Date | null,
          removable: normalizeAdminEmail(a.email) !== me,
          isYou: normalizeAdminEmail(a.email) === me,
        })),
    ];

    return {
      admins,
      devOpenAccess: devAllowsAnyAdmin(envEmails),
    };
  }),

  add: adminProcedure
    .input(
      z.object({
        email: z
          .string()
          .trim()
          .email("Enter a full email address, like name@gmail.com"),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const email = normalizeAdminEmail(input.email);
      if (envAdminEmails().includes(email)) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `${email} is already an admin (configured in the environment).`,
        });
      }
      const existing = await ctx.prisma.adminUser.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
      });
      if (existing) {
        throw new TRPCError({
          code: "CONFLICT",
          message: `${email} is already an admin.`,
        });
      }
      return ctx.prisma.adminUser.create({
        data: { email, addedBy: ctx.session.user.email ?? null },
      });
    }),

  remove: adminProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const admin = await ctx.prisma.adminUser.findUnique({
        where: { id: input.id },
      });
      if (!admin) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "That admin was already removed.",
        });
      }
      const me = ctx.session.user.email
        ? normalizeAdminEmail(ctx.session.user.email)
        : null;
      if (normalizeAdminEmail(admin.email) === me) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message:
            "You can't remove yourself. Ask another admin to remove you.",
        });
      }
      await ctx.prisma.adminUser.delete({ where: { id: admin.id } });
      return { ok: true };
    }),
});
