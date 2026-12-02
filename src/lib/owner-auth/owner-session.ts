/**
 * Owner authentication: pure Node crypto, no framework code and no new
 * dependencies. There is exactly one account (the site owner) and no user
 * database.
 *
 * Configuration (server environment only, never exposed to the browser):
 * - `IGNIWATCH_OWNER_PASSWORD_HASH`: an scrypt hash made by
 *   `npm run owner:hash-password` (format `scrypt:N:r:p:salt:key`, base64
 *   salt/key; colons rather than `$` so it's safe in shell and .env files).
 * - `IGNIWATCH_OWNER_SESSION_SECRET`: at least 32 random characters, used
 *   to sign session cookies.
 * If either is missing or malformed, owner access is disabled: nobody can
 * sign in, and every owner page and endpoint stays closed.
 *
 * Session token: `v1.<expiresAtMs>.<nonce>.<signature>`, an HMAC-SHA256
 * over the payload, keyed by the session secret and bound to the current
 * password hash. Changing the password or the secret signs everyone out.
 * Stateless, so a server restart keeps the owner signed in until expiry.
 */
import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

export const OWNER_SESSION_COOKIE = "igniwatch_owner";
export const OWNER_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
export const OWNER_SESSION_SECRET_MIN_LENGTH = 32;
export const OWNER_PASSWORD_MAX_LENGTH = 256;

const SCRYPT_DEFAULTS = { N: 16384, r: 8, p: 1, keyLength: 32 } as const;

function scrypt(password: string, salt: Buffer, keyLength: number, options: ScryptOptions): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keyLength, options, (error, key) => (error ? reject(error) : resolve(key)));
  });
}

type ParsedHash = { N: number; r: number; p: number; salt: Buffer; key: Buffer };

function parsePasswordHash(encoded: string): ParsedHash | null {
  const parts = encoded.trim().split(":");
  if (parts.length !== 6 || parts[0] !== "scrypt") return null;
  const [N, r, p] = parts.slice(1, 4).map(Number);
  if (![N, r, p].every((n) => Number.isSafeInteger(n) && n > 0)) return null;
  // Power of two, within sane bounds (keeps a bad config from hanging the server).
  if (N < 1024 || N > 1 << 20 || (N & (N - 1)) !== 0 || r > 32 || p > 16) return null;
  const salt = Buffer.from(parts[4], "base64");
  const key = Buffer.from(parts[5], "base64");
  if (salt.length < 16 || key.length < 16 || key.length > 64) return null;
  return { N, r, p, salt, key };
}

export async function hashOwnerPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const { N, r, p, keyLength } = SCRYPT_DEFAULTS;
  const key = await scrypt(password, salt, keyLength, { N, r, p, maxmem: 128 * N * r * 2 });
  return ["scrypt", N, r, p, salt.toString("base64"), key.toString("base64")].join(":");
}

export async function verifyOwnerPassword(password: string, encodedHash: string): Promise<boolean> {
  const parsed = parsePasswordHash(encodedHash);
  if (!parsed || password.length === 0 || password.length > OWNER_PASSWORD_MAX_LENGTH) return false;
  const candidate = await scrypt(password, parsed.salt, parsed.key.length, {
    N: parsed.N,
    r: parsed.r,
    p: parsed.p,
    maxmem: 128 * parsed.N * parsed.r * 2,
  });
  return timingSafeEqual(candidate, parsed.key);
}

export type OwnerAuthConfig = { passwordHash: string; sessionSecret: string };

/** The owner-auth configuration, or null when it is absent or invalid (owner access disabled). */
export function resolveOwnerAuthConfig(env: Record<string, string | undefined>): OwnerAuthConfig | null {
  const passwordHash = env.IGNIWATCH_OWNER_PASSWORD_HASH?.trim() ?? "";
  const sessionSecret = env.IGNIWATCH_OWNER_SESSION_SECRET ?? "";
  if (!parsePasswordHash(passwordHash)) return null;
  if (sessionSecret.length < OWNER_SESSION_SECRET_MIN_LENGTH) return null;
  return { passwordHash, sessionSecret };
}

function sign(payload: string, config: OwnerAuthConfig): string {
  return createHmac("sha256", config.sessionSecret).update(`${config.passwordHash}\n${payload}`).digest("base64url");
}

export function createOwnerSessionToken(config: OwnerAuthConfig, now: number): string {
  const payload = `v1.${now + OWNER_SESSION_TTL_MS}.${randomBytes(12).toString("base64url")}`;
  return `${payload}.${sign(payload, config)}`;
}

export function verifyOwnerSessionToken(token: string | undefined | null, config: OwnerAuthConfig | null, now: number): boolean {
  if (!config || !token || token.length > 256) return false;
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return false;
  const payload = parts.slice(0, 3).join(".");
  const expected = Buffer.from(sign(payload, config));
  const actual = Buffer.from(parts[3]);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return false;
  const expiresAt = Number(parts[1]);
  // Expired, or further out than any token this server issues.
  return Number.isSafeInteger(expiresAt) && expiresAt > now && expiresAt <= now + OWNER_SESSION_TTL_MS;
}
