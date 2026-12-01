import { describe, expect, it } from "vitest";
import {
  createLiveShareCreateRateLimiter,
  createSlidingWindowLimiter,
  LIVE_SHARE_CREATE_LIMIT_PER_CLIENT,
  LIVE_SHARE_CREATE_WINDOW_MS,
  resolveClientKey,
} from "./rate-limit";

const T0 = 1_800_000_000_000;

describe("createSlidingWindowLimiter", () => {
  it("allows up to the limit, then refuses with the time until the oldest event ages out", () => {
    const limiter = createSlidingWindowLimiter({ limit: 3, windowMs: 60_000 });
    for (let i = 0; i < 3; i++) {
      expect(limiter.peek("a", T0 + i * 1000)).toEqual({ allowed: true });
      limiter.record("a", T0 + i * 1000);
    }
    expect(limiter.peek("a", T0 + 10_000)).toEqual({ allowed: false, retryAfterMs: 50_000 });
  });

  it("slides: frees capacity as old events leave the window", () => {
    const limiter = createSlidingWindowLimiter({ limit: 2, windowMs: 60_000 });
    limiter.record("a", T0);
    limiter.record("a", T0 + 30_000);
    expect(limiter.peek("a", T0 + 59_999).allowed).toBe(false);
    expect(limiter.peek("a", T0 + 60_000).allowed).toBe(true);
  });

  it("tracks keys independently and drops keys whose window is empty", () => {
    const limiter = createSlidingWindowLimiter({ limit: 1, windowMs: 1000 });
    limiter.record("a", T0);
    expect(limiter.peek("b", T0).allowed).toBe(true);
    expect(limiter.size()).toBe(1);
    limiter.peek("a", T0 + 1000);
    expect(limiter.size()).toBe(0);
  });

  it("bounds memory by evicting the least recently recorded key", () => {
    const limiter = createSlidingWindowLimiter({ limit: 1, windowMs: 60_000, maxKeys: 2 });
    limiter.record("a", T0);
    limiter.record("b", T0 + 1);
    limiter.record("c", T0 + 2);
    expect(limiter.size()).toBe(2);
    expect(limiter.peek("a", T0 + 3).allowed).toBe(true); // evicted
    expect(limiter.peek("c", T0 + 3).allowed).toBe(false);
  });
});

describe("createLiveShareCreateRateLimiter", () => {
  it("allows normal sharing and refuses beyond the per-client limit", () => {
    const limiter = createLiveShareCreateRateLimiter();
    for (let i = 0; i < LIVE_SHARE_CREATE_LIMIT_PER_CLIENT; i++) {
      expect(limiter.consume("203.0.113.5", T0 + i).allowed).toBe(true);
    }
    const refused = limiter.consume("203.0.113.5", T0 + 100);
    expect(refused.allowed).toBe(false);
    expect(refused.allowed === false && refused.retryAfterMs).toBe(LIVE_SHARE_CREATE_WINDOW_MS - 100);
    expect(limiter.consume("198.51.100.7", T0 + 100).allowed).toBe(true);
  });

  it("enforces the global ceiling even when every request claims a different client", () => {
    const limiter = createLiveShareCreateRateLimiter({ perClientLimit: 5, globalLimit: 20, windowMs: 60_000 });
    let allowed = 0;
    for (let i = 0; i < 100; i++) if (limiter.consume(`spoofed-${i}`, T0 + i).allowed) allowed++;
    expect(allowed).toBe(20);
  });

  it("does not consume global budget for a client that is already over its own limit", () => {
    const limiter = createLiveShareCreateRateLimiter({ perClientLimit: 2, globalLimit: 3, windowMs: 60_000 });
    limiter.consume("a", T0);
    limiter.consume("a", T0);
    for (let i = 0; i < 10; i++) expect(limiter.consume("a", T0).allowed).toBe(false);
    expect(limiter.consume("b", T0).allowed).toBe(true); // global still has room for one
    expect(limiter.consume("c", T0).allowed).toBe(false);
  });
});

describe("resolveClientKey", () => {
  it.each([
    [null, "unknown"],
    ["", "unknown"],
    ["203.0.113.5", "203.0.113.5"],
    ["spoofed, 10.0.0.1, 203.0.113.5", "203.0.113.5"],
    ["::ffff:127.0.0.1", "127.0.0.1"],
    ["203.0.113.5:51234", "203.0.113.5"],
    ["[2001:db8::1]:443", "2001:db8::1"],
    ["2001:DB8::1", "2001:db8::1"],
    [" , ", "unknown"],
  ])("%j -> %s", (header, expected) => {
    expect(resolveClientKey(header)).toBe(expected);
  });
});
