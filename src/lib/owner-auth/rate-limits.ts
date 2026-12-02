/**
 * In-memory rate limits for the analytics event endpoint and owner sign-in.
 * These reuse the live-share per-client + global sliding-window limiter.
 * The per-client key (the rightmost X-Forwarded-For entry) exists only in
 * this process's memory for the window's duration. It is never written to
 * disk or to the analytics counters.
 */
import { createLiveShareCreateRateLimiter, type CreateRateLimiter } from "@/lib/live-share/rate-limit";

type Scope = typeof globalThis & {
  __igniwatchAnalyticsEventLimiter?: CreateRateLimiter;
  __igniwatchOwnerLoginLimiter?: CreateRateLimiter;
};

/** Visits and starts: generous for a real person, a ceiling for scripted inflation. */
export function getAnalyticsEventRateLimiter(): CreateRateLimiter {
  const scope = globalThis as Scope;
  scope.__igniwatchAnalyticsEventLimiter ??= createLiveShareCreateRateLimiter({
    perClientLimit: 120,
    globalLimit: 6000,
    windowMs: 10 * 60 * 1000,
  });
  return scope.__igniwatchAnalyticsEventLimiter;
}

/** Sign-in attempts (successful or not): slows password guessing. */
export function getOwnerLoginRateLimiter(): CreateRateLimiter {
  const scope = globalThis as Scope;
  scope.__igniwatchOwnerLoginLimiter ??= createLiveShareCreateRateLimiter({
    perClientLimit: 10,
    globalLimit: 100,
    windowMs: 15 * 60 * 1000,
  });
  return scope.__igniwatchOwnerLoginLimiter;
}
