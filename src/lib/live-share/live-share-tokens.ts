/**
 * Server-only identifiers and secrets for live sharing (Node `crypto`).
 *
 * Two separate values, deliberately:
 * - the share **id** is public — it's in the link a viewer opens, and
 *   only grants read access;
 * - the **owner token** is a separate secret held only by the
 *   originating tab, required for every write. Only its SHA-256 hash is
 *   ever stored, and comparisons are constant-time.
 *
 * Both are cryptographically random (128-bit id, 256-bit token), so a
 * link can't be guessed or enumerated, and holding a link never lets a
 * viewer derive the owner token.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export function generateLiveShareId(): string {
  return randomBytes(16).toString("base64url");
}

export function generateOwnerToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashOwnerToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function verifyOwnerToken(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashOwnerToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length || expected.length === 0) return false;
  return timingSafeEqual(actual, expected);
}

/** Reads `Authorization: Bearer <token>`; null when absent or malformed. */
export function readBearerToken(authorizationHeader: string | null): string | null {
  if (!authorizationHeader) return null;
  const match = /^Bearer ([A-Za-z0-9_-]{20,200})$/.exec(authorizationHeader.trim());
  return match ? match[1] : null;
}
