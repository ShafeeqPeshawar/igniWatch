/**
 * Rate limiting for creating live shares (POST /api/live/countdown).
 * Pure and framework-independent: callers pass `now`; state lives in a
 * limiter instance the route keeps on `globalThis` (one per process).
 *
 * Two independent sliding windows, both required to pass:
 *
 * - **Per client** — keyed on the *rightmost* `X-Forwarded-For` entry
 *   (`resolveClientKey`). Next.js only fills that header from the socket
 *   address when it's absent (`??=` in its base server), so behind a
 *   reverse proxy that appends the connecting address the rightmost
 *   entry is the real client. When `next start` is exposed directly, a
 *   client can send its own header and rotate it — which is why there is
 *   also:
 * - **Global** — one window for all creations in this process,
 *   independent of any header, so spoofing can't push total creations
 *   (and disk usage) past a fixed ceiling.
 *
 * In-memory by design, matching the single-process file store
 * (live-share-store.ts): restarting the server resets the windows, and a
 * multi-instance deployment needs a shared limiter alongside a shared
 * store.
 */

export const LIVE_SHARE_CREATE_LIMIT_PER_CLIENT = 10;
export const LIVE_SHARE_CREATE_LIMIT_GLOBAL = 300;
export const LIVE_SHARE_CREATE_WINDOW_MS = 10 * 60 * 1000;
/** Bound on tracked clients; beyond it, the least recently seen are evicted (the global window still applies). */
export const LIVE_SHARE_RATE_LIMIT_MAX_KEYS = 10_000;

export type RateLimitDecision = { allowed: true } | { allowed: false; retryAfterMs: number };

export type SlidingWindowLimiter = {
  /** Whether one more event for `key` would be allowed right now. Never records. */
  peek(key: string, now: number): RateLimitDecision;
  /** Records one event for `key`. */
  record(key: string, now: number): void;
  /** Number of keys currently tracked (for tests/diagnostics). */
  size(): number;
};

export function createSlidingWindowLimiter(options: {
  limit: number;
  windowMs: number;
  maxKeys?: number;
}): SlidingWindowLimiter {
  const { limit, windowMs, maxKeys = Number.POSITIVE_INFINITY } = options;
  // Map insertion order doubles as least-recently-recorded order.
  const events = new Map<string, number[]>();

  function prune(key: string, now: number): number[] {
    const timestamps = events.get(key);
    if (!timestamps) return [];
    const fresh = timestamps.filter((t) => now - t < windowMs);
    if (fresh.length === 0) events.delete(key);
    else events.set(key, fresh);
    return fresh;
  }

  return {
    peek(key, now) {
      const fresh = prune(key, now);
      if (fresh.length < limit) return { allowed: true };
      // The window frees up when its oldest event ages out.
      return { allowed: false, retryAfterMs: Math.max(1, fresh[0] + windowMs - now) };
    },

    record(key, now) {
      const fresh = prune(key, now);
      fresh.push(now);
      events.delete(key);
      events.set(key, fresh);
      while (events.size > maxKeys) {
        const oldest = events.keys().next().value;
        if (oldest === undefined) break;
        events.delete(oldest);
      }
    },

    size() {
      return events.size;
    },
  };
}

/** Strips IPv4-mapped IPv6 and port suffixes so one client always maps to one key. */
function normalizeAddress(address: string): string {
  let value = address.trim().toLowerCase();
  if (value.startsWith("[")) value = value.slice(1, value.indexOf("]") > 0 ? value.indexOf("]") : undefined);
  else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(value)) value = value.slice(0, value.lastIndexOf(":"));
  if (value.startsWith("::ffff:") && value.includes(".")) value = value.slice("::ffff:".length);
  return value;
}

/** The rate-limit key for a request: the rightmost X-Forwarded-For entry, else "unknown". */
export function resolveClientKey(forwardedFor: string | null): string {
  if (!forwardedFor) return "unknown";
  const entries = forwardedFor
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  const rightmost = entries[entries.length - 1];
  if (!rightmost) return "unknown";
  return normalizeAddress(rightmost).slice(0, 64) || "unknown";
}

export type CreateRateLimiter = {
  /** Checks both windows and, only if both allow it, records the creation. */
  consume(clientKey: string, now: number): RateLimitDecision;
};

export function createLiveShareCreateRateLimiter(options?: {
  perClientLimit?: number;
  globalLimit?: number;
  windowMs?: number;
  maxKeys?: number;
}): CreateRateLimiter {
  const windowMs = options?.windowMs ?? LIVE_SHARE_CREATE_WINDOW_MS;
  const perClient = createSlidingWindowLimiter({
    limit: options?.perClientLimit ?? LIVE_SHARE_CREATE_LIMIT_PER_CLIENT,
    windowMs,
    maxKeys: options?.maxKeys ?? LIVE_SHARE_RATE_LIMIT_MAX_KEYS,
  });
  const global = createSlidingWindowLimiter({ limit: options?.globalLimit ?? LIVE_SHARE_CREATE_LIMIT_GLOBAL, windowMs });
  const GLOBAL_KEY = "*";

  return {
    consume(clientKey, now) {
      const clientDecision = perClient.peek(clientKey, now);
      const globalDecision = global.peek(GLOBAL_KEY, now);
      // A refused request consumes nothing, so a client that is over its
      // own limit can't also drain the global budget.
      if (!clientDecision.allowed || !globalDecision.allowed) {
        const waits = [clientDecision, globalDecision].flatMap((d) => (d.allowed ? [] : [d.retryAfterMs]));
        return { allowed: false, retryAfterMs: Math.max(...waits) };
      }
      perClient.record(clientKey, now);
      global.record(GLOBAL_KEY, now);
      return { allowed: true };
    },
  };
}

type GlobalWithLimiter = typeof globalThis & { __igniwatchLiveShareCreateLimiter?: CreateRateLimiter };

/** The process-wide limiter (shared across route bundles and dev hot reloads, like the store). */
export function getLiveShareCreateRateLimiter(): CreateRateLimiter {
  const scope = globalThis as GlobalWithLimiter;
  scope.__igniwatchLiveShareCreateLimiter ??= createLiveShareCreateRateLimiter();
  return scope.__igniwatchLiveShareCreateLimiter;
}
