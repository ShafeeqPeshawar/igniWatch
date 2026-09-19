/**
 * A minimal external "clock" store shared by every ticking tool on the page
 * (stopwatch, countdown, and future timers/clocks): while at least one
 * subscriber is active it runs a single requestAnimationFrame loop
 * (recomputing immediately on tab-visibility regain, since rAF is throttled
 * while hidden) and notifies subscribers each frame. `getSnapshot` returns
 * the timestamp captured at the last tick rather than calling `Date.now()`
 * itself, so repeated reads within one render pass stay consistent — a
 * requirement of React's `useSyncExternalStore`, and the reason this can't
 * just be `Date.now()` called directly during render (React treats that as
 * an impure render, since it can return a different value on every call).
 *
 * Extracted from the stopwatch's original inline version (Phase 2) so every
 * ticking tool shares one RAF loop rather than each running its own — see
 * docs/ARCHITECTURE.md, "Timing engine principles".
 */
function createClockStore() {
  let now = Date.now();
  let frame: number | null = null;
  const listeners = new Set<() => void>();

  function notify() {
    now = Date.now();
    listeners.forEach((listener) => listener());
  }

  function loop() {
    notify();
    frame = requestAnimationFrame(loop);
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "visible") notify();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (frame === null) {
        frame = requestAnimationFrame(loop);
        document.addEventListener("visibilitychange", handleVisibilityChange);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && frame !== null) {
          cancelAnimationFrame(frame);
          frame = null;
          document.removeEventListener("visibilitychange", handleVisibilityChange);
        }
      };
    },
    getSnapshot() {
      return now;
    },
  };
}

export const sharedClockStore = createClockStore();

/** Used when a consumer isn't currently running — a static, unchanging snapshot. */
export const idleClockSubscribe = () => () => {};
export const idleClockSnapshot = () => 0;
export const serverClockSnapshot = () => 0;
