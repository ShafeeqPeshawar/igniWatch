import { describe, expect, it } from "vitest";
import {
  createOwnerSessionToken,
  hashOwnerPassword,
  OWNER_SESSION_TTL_MS,
  resolveOwnerAuthConfig,
  verifyOwnerPassword,
  verifyOwnerSessionToken,
  type OwnerAuthConfig,
} from "./owner-session";
import { isSameOriginRequest } from "./request-origin";

const SECRET = "s".repeat(40);

describe("owner password hashing", () => {
  it("verifies the right password and rejects others", async () => {
    const hash = await hashOwnerPassword("correct horse battery");
    expect(hash).toMatch(/^scrypt:16384:8:1:[A-Za-z0-9+/=]+:[A-Za-z0-9+/=]+$/);
    expect(hash).not.toContain("correct");
    expect(await verifyOwnerPassword("correct horse battery", hash)).toBe(true);
    expect(await verifyOwnerPassword("correct horse batterY", hash)).toBe(false);
    expect(await verifyOwnerPassword("", hash)).toBe(false);
    expect(await verifyOwnerPassword("x".repeat(300), hash)).toBe(false);
  });

  it("salts every hash", async () => {
    expect(await hashOwnerPassword("same")).not.toBe(await hashOwnerPassword("same"));
  });

  it("refuses malformed or unsafe hash strings", async () => {
    for (const bad of ["", "plain", "scrypt:16384:8:1:abc", "bcrypt:1:2:3:aaaaaaaaaaaaaaaaaaaaaa==:bbbbbbbbbbbbbbbbbbbbbb==", "scrypt:1000:8:1:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAAAAAAAAAAAA==", "scrypt:4194304:8:1:AAAAAAAAAAAAAAAAAAAAAA==:AAAAAAAAAAAAAAAAAAAAAA=="]) {
      expect(await verifyOwnerPassword("anything", bad)).toBe(false);
    }
  });
});

describe("resolveOwnerAuthConfig", () => {
  it("needs both a valid hash and a long enough secret; otherwise owner access is off", async () => {
    const hash = await hashOwnerPassword("pw-for-config-test");
    expect(resolveOwnerAuthConfig({ IGNIWATCH_OWNER_PASSWORD_HASH: hash, IGNIWATCH_OWNER_SESSION_SECRET: SECRET })).toEqual({
      passwordHash: hash,
      sessionSecret: SECRET,
    });
    expect(resolveOwnerAuthConfig({})).toBeNull();
    expect(resolveOwnerAuthConfig({ IGNIWATCH_OWNER_PASSWORD_HASH: hash })).toBeNull();
    expect(resolveOwnerAuthConfig({ IGNIWATCH_OWNER_PASSWORD_HASH: hash, IGNIWATCH_OWNER_SESSION_SECRET: "short" })).toBeNull();
    expect(resolveOwnerAuthConfig({ IGNIWATCH_OWNER_PASSWORD_HASH: "hunter2", IGNIWATCH_OWNER_SESSION_SECRET: SECRET })).toBeNull();
  });
});

describe("owner session tokens", () => {
  const now = 1_800_000_000_000;
  let config: OwnerAuthConfig;

  it("accepts a fresh token until it expires", async () => {
    config = { passwordHash: await hashOwnerPassword("session-test"), sessionSecret: SECRET };
    const token = createOwnerSessionToken(config, now);
    expect(verifyOwnerSessionToken(token, config, now)).toBe(true);
    expect(verifyOwnerSessionToken(token, config, now + OWNER_SESSION_TTL_MS - 1)).toBe(true);
    expect(verifyOwnerSessionToken(token, config, now + OWNER_SESSION_TTL_MS)).toBe(false);
  });

  it("rejects tampering, other secrets, a changed password, and garbage", async () => {
    config ??= { passwordHash: await hashOwnerPassword("session-test"), sessionSecret: SECRET };
    const token = createOwnerSessionToken(config, now);
    const [v, expiresAt, nonce, signature] = token.split(".");
    // Extending the expiry invalidates the signature.
    expect(verifyOwnerSessionToken(`${v}.${Number(expiresAt) + 1}.${nonce}.${signature}`, config, now)).toBe(false);
    // Always a different last character (a fixed "A" left the token unchanged whenever the signature ended in "A").
    const tamperedLast = signature.endsWith("A") ? "B" : "A";
    expect(verifyOwnerSessionToken(`${v}.${expiresAt}.${nonce}.${signature.slice(0, -1)}${tamperedLast}`, config, now)).toBe(false);
    expect(verifyOwnerSessionToken(token, { ...config, sessionSecret: "t".repeat(40) }, now)).toBe(false);
    expect(verifyOwnerSessionToken(token, { ...config, passwordHash: await hashOwnerPassword("new password") }, now)).toBe(false);
    expect(verifyOwnerSessionToken(token, null, now)).toBe(false);
    for (const bad of [undefined, null, "", "v1", "a.b.c.d", "x".repeat(300)]) {
      expect(verifyOwnerSessionToken(bad, config, now)).toBe(false);
    }
  });

  it("rejects a validly signed token that claims a lifetime longer than the server issues", async () => {
    config ??= { passwordHash: await hashOwnerPassword("session-test"), sessionSecret: SECRET };
    const future = createOwnerSessionToken(config, now + OWNER_SESSION_TTL_MS);
    expect(verifyOwnerSessionToken(future, config, now)).toBe(false);
  });
});

describe("isSameOriginRequest", () => {
  it("trusts Sec-Fetch-Site when present", () => {
    expect(isSameOriginRequest({ secFetchSite: "same-origin", origin: null, host: "a.test" })).toBe(true);
    expect(isSameOriginRequest({ secFetchSite: "cross-site", origin: "https://a.test", host: "a.test" })).toBe(false);
    expect(isSameOriginRequest({ secFetchSite: "same-site", origin: "https://sub.a.test", host: "a.test" })).toBe(false);
    expect(isSameOriginRequest({ secFetchSite: "none", origin: null, host: "a.test" })).toBe(false);
  });

  it("falls back to comparing Origin with Host, and refuses when neither header is present", () => {
    expect(isSameOriginRequest({ secFetchSite: null, origin: "https://a.test", host: "a.test" })).toBe(true);
    expect(isSameOriginRequest({ secFetchSite: null, origin: "http://localhost:3000", host: "localhost:3000" })).toBe(true);
    expect(isSameOriginRequest({ secFetchSite: null, origin: "https://evil.test", host: "a.test" })).toBe(false);
    expect(isSameOriginRequest({ secFetchSite: null, origin: "null", host: "a.test" })).toBe(false);
    expect(isSameOriginRequest({ secFetchSite: null, origin: null, host: "a.test" })).toBe(false);
  });
});
