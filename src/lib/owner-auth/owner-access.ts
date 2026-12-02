/**
 * Server-only owner access checks, used by the /owner pages and
 * /api/owner routes. This file only works on the server: it reads
 * `process.env` and the request cookies.
 */
import { cookies } from "next/headers";
import { OWNER_SESSION_COOKIE, resolveOwnerAuthConfig, verifyOwnerSessionToken, type OwnerAuthConfig } from "./owner-session";

export function getOwnerAuthConfig(): OwnerAuthConfig | null {
  return resolveOwnerAuthConfig(process.env);
}

/** True only for a request carrying a valid, unexpired owner session cookie. */
export async function isOwnerSignedIn(now = Date.now()): Promise<boolean> {
  const token = (await cookies()).get(OWNER_SESSION_COOKIE)?.value;
  return verifyOwnerSessionToken(token, getOwnerAuthConfig(), now);
}

export const OWNER_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: "strict",
  // Browsers treat http://localhost as secure, so local `next start` works too.
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
