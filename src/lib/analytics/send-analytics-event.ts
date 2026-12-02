import type { AnalyticsEvent } from "./analytics-model";

/**
 * Browser side of owner analytics: fire-and-forget POST of `{ tool, kind }`
 * to the same-origin event endpoint. Sends no cookies (`credentials:
 * "omit"`) and no identifiers. `keepalive` lets a visit or start be
 * delivered even if the page is closed right away. Failures are ignored:
 * analytics never affects the timers.
 */
export function sendAnalyticsEvent(event: AnalyticsEvent): void {
  if (typeof window === "undefined" || typeof fetch !== "function") return;
  try {
    fetch("/api/analytics/event", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(event),
      credentials: "omit",
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Never let analytics break a timer.
  }
}
