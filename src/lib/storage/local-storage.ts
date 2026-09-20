/**
 * A minimal, safe `localStorage` wrapper — every operation is wrapped in
 * try/catch and degrades to a no-op/null rather than throwing, since
 * storage can be unavailable for reasons entirely outside the app's
 * control (private browsing, disabled storage, quota, SSR). This is the
 * same graceful-degradation discipline Countdown/Pomodoro already apply
 * inline in their own hooks (see docs/ARCHITECTURE.md, Persistence) —
 * extracted here now that the World Clock's saved-location list is a
 * genuinely more complex persisted value worth a shared, tested
 * primitive. Existing tools are deliberately not retrofitted to use this;
 * nothing about their current approach is broken.
 *
 * Deliberately has no JSON/domain knowledge — parsing and safe fallback
 * for malformed values is the caller's concern (see
 * src/lib/timezone/saved-location.ts), mirroring how resolveStoredPlan
 * etc. already work elsewhere in this codebase.
 */

export function safeGetItem(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSetItem(key: string, value: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Unavailable — the value just won't persist across visits.
  }
}

export function safeRemoveItem(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // See safeSetItem.
  }
}
