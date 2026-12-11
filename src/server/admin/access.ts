import { type PrismaClient } from "@prisma/client";
import { env } from "env/server.mjs";

/**
 * Who can use /admin:
 * - anyone listed in the ADMIN_ALLOWED_EMAILS env var (comma separated), or
 * - anyone added from the admin UI (AdminUser table).
 * In development with ADMIN_ALLOWED_EMAILS empty, any signed-in user is an
 * admin so the app is easy to work on locally.
 * Emails are compared case-insensitively.
 */

export type AdminSource = "environment" | "database" | "development";

export const normalizeAdminEmail = (email: string): string =>
  email.trim().toLowerCase();

export const parseAdminAllowList = (raw: string | undefined | null): string[] =>
  (raw ?? "")
    .split(",")
    .map(normalizeAdminEmail)
    .filter((e) => e.length > 0);

export const envAdminEmails = (): string[] =>
  parseAdminAllowList(env.ADMIN_ALLOWED_EMAILS);

export const devAllowsAnyAdmin = (
  allowList: readonly string[] = envAdminEmails(),
  nodeEnv: string | undefined = process.env.NODE_ENV
): boolean => nodeEnv === "development" && allowList.length === 0;

/** Why `email` is an admin, or null if it isn't. */
export const adminSourceForEmail = async (
  prisma: Pick<PrismaClient, "adminUser">,
  email: string | null | undefined,
  allowList: readonly string[] = envAdminEmails(),
  nodeEnv: string | undefined = process.env.NODE_ENV
): Promise<AdminSource | null> => {
  if (email) {
    const normalized = normalizeAdminEmail(email);
    if (allowList.includes(normalized)) {
      return "environment";
    }
    const dbAdmin = await prisma.adminUser.findFirst({
      where: { email: { equals: normalized, mode: "insensitive" } },
      select: { id: true },
    });
    if (dbAdmin) {
      return "database";
    }
  }
  if (devAllowsAnyAdmin(allowList, nodeEnv)) {
    return "development";
  }
  return null;
};
