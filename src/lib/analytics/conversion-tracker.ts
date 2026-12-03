/**
 * Decides when a Time Zone Converter conversion is "completed" for owner
 * analytics. Framework-independent: the caller injects the timer functions.
 *
 * A conversion counts once when all of these hold:
 * - the user has changed something (source, date, time, Today/Tomorrow/Now,
 *   an ambiguity choice, a correction, or adding a target city). The default
 *   conversion shown on page load never counts by itself;
 * - the result resolves (a valid instant, at least one target city);
 * - that result then stays unchanged for `settleMs`, so typing "1" then
 *   "12" in the hour field, or any number of re-renders, counts once at most;
 * - it differs from the last conversion counted, so returning to it or
 *   reordering targets doesn't recount.
 *
 * The signature is the source zone plus the converted instant. Adding a
 * second target city, reordering, or switching 12/24-hour format doesn't
 * change it.
 */
export const CONVERSION_SETTLE_MS = 2000;

export function conversionSignature(sourceZone: string, instant: number | null, targetCount: number): string | null {
  return instant === null || targetCount === 0 ? null : `${sourceZone}|${instant}`;
}

export type ConversionTracker = {
  /** Call from every user-initiated input change. */
  markUserEdit(): void;
  /** Call whenever the current signature may have changed (e.g. from an effect). */
  update(signature: string | null): void;
  /** Cancels a pending count (unmount). */
  dispose(): void;
};

export function createConversionTracker(options: {
  onComplete: () => void;
  settleMs?: number;
  schedule?: (callback: () => void, ms: number) => unknown;
  cancel?: (handle: unknown) => void;
}): ConversionTracker {
  const settleMs = options.settleMs ?? CONVERSION_SETTLE_MS;
  const schedule = options.schedule ?? ((callback, ms) => setTimeout(callback, ms));
  const cancel = options.cancel ?? ((handle) => clearTimeout(handle as ReturnType<typeof setTimeout>));
  let edited = false;
  let pending: unknown = null;
  let pendingSignature: string | null = null;
  let lastCounted: string | null = null;
  let current: string | null = null;

  function clearPending() {
    if (pending !== null) cancel(pending);
    pending = null;
    pendingSignature = null;
  }

  function arm() {
    if (!edited || current === null || current === lastCounted) {
      clearPending();
      return;
    }
    if (pendingSignature === current) return; // already waiting on this exact result
    clearPending();
    pendingSignature = current;
    pending = schedule(() => {
      pending = null;
      pendingSignature = null;
      if (current !== null && current !== lastCounted) {
        lastCounted = current;
        options.onComplete();
      }
    }, settleMs);
  }

  return {
    markUserEdit() {
      edited = true;
      // A new edit restarts the settle window even if the result is unchanged
      // (e.g. retyping the same minute), so a burst of edits counts once.
      clearPending();
      arm();
    },
    update(signature) {
      if (signature === current) return;
      current = signature;
      arm();
    },
    dispose() {
      clearPending();
    },
  };
}
