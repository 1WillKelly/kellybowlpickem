import { initTRPC, TRPCError } from "@trpc/server";
import { adminSourceForEmail } from "server/admin/access";
import superjson from "superjson";

import { type Context } from "./context";

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  errorFormatter({ shape }) {
    return shape;
  },
});

export const router = t.router;

/**
 * Unprotected procedure
 **/
export const publicProcedure = t.procedure;

/**
 * Reusable middleware to ensure
 * users are logged in
 */
const isAuthed = t.middleware(({ ctx, next }) => {
  if (!ctx.session || !ctx.session.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }
  return next({
    ctx: {
      // infers the `session` as non-nullable
      session: { ...ctx.session, user: ctx.session.user },
    },
  });
});

/**
 * Signed in AND an admin (ADMIN_ALLOWED_EMAILS or the AdminUser table; see
 * server/admin/access.ts). Signed-in non-admins get FORBIDDEN so the UI can
 * tell "not signed in" apart from "not an admin yet".
 */
const requireAdmin = t.middleware(async ({ ctx, next }) => {
  if (!ctx.session || !ctx.session.user) {
    throw new TRPCError({ code: "UNAUTHORIZED" });
  }

  const adminSource = await adminSourceForEmail(
    ctx.prisma,
    ctx.session.user.email
  );

  if (!adminSource) {
    console.error("Non-admin tried to access: ", ctx.session.user.email);
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "This account isn't an admin yet.",
    });
  }
  return next({
    ctx: {
      // infers the `session` as non-nullable
      session: { ...ctx.session, user: ctx.session.user },
      adminSource,
    },
  });
});

/**
 * Protected procedure
 **/
export const protectedProcedure = t.procedure.use(isAuthed);

/**
 * Admin procedure
 **/
export const adminProcedure = t.procedure.use(isAuthed).use(requireAdmin);
