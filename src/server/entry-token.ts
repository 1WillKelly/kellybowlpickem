import { createHmac, timingSafeEqual } from "crypto";
import { env } from "env/server.mjs";

/**
 * Entry tokens let someone keep editing their picks without an account.
 * A token is `<participantId>.<hmac>`: it can't be forged without the server
 * secret, but anyone who knows a participant's email can get one (see
 * docs/2026-27-season-plan.md, Phase 3, for tightening this with a magic link).
 */
const secret = (): string => {
  if (env.NEXTAUTH_SECRET) {
    return env.NEXTAUTH_SECRET;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("NEXTAUTH_SECRET is required to sign entry tokens");
  }
  return "dev-only-entry-token-secret";
};

const sign = (participantId: string): string =>
  createHmac("sha256", secret())
    .update(`entry:${participantId}`)
    .digest("base64url");

export const createEntryToken = (participantId: string): string =>
  `${participantId}.${sign(participantId)}`;

/** Returns the participant id, or null if the token is invalid. */
export const verifyEntryToken = (token: string): string | null => {
  const [participantId, signature] = token.split(".");
  if (!participantId || !signature) {
    return null;
  }
  const expected = Buffer.from(sign(participantId));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return null;
  }
  return participantId;
};

export const normalizeEmail = (email: string): string =>
  email.trim().toLowerCase();
