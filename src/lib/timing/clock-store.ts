/**
 * External "clock" stores shared by every ticking tool on the page.
 * `getSnapshot` always returns a timestamp captured at the last tick
 * rather than calling `Date.now()` itself, so repeated reads within one
 * render pass stay consistent — a requirement of React's
 * `useSyncExternalStore`, and the reason this can't just be `Date.now()`
 * called directly during render (React treats that as an impure render,
 * since it can return a different value on every call).
 *
 * Two stores exist, deliberately at different frequencies:
 *
 * - `sharedClockStore` — a single `requestAnimationFrame` loop (~60Hz),
 *   for the stopwatch and countdown timer, which display hundredths/whole
 *   seconds against a running deadline and need frame-accurate updates.
 *   Extracted from the stopwatch's original inline version (Phase 2) so
 *   every ticking tool at that frequency shares one RAF loop rather than
 *   each running its own.
 * - `wallClockStore` — a ~1Hz `setInterval` source, for wall-clock
 *   displays like the World Clock (Phase 5) that only ever need
 *   whole-second precision. Reusing the 60Hz store for a value that only
 *   changes once a second would notify every subscriber ~60x more often
 *   than the display could ever show — see docs/PERFORMANCE.md.
 *
 * Both share the same subscribe-only-while-active lifecycle and the same
 * tab-visibility correction (recomputing immediately on regaining
 * visibility, since browsers throttle both `requestAnimationFrame` and
 * `setInterval` while hidden) — `createClockStore` below is the common
 * shape; only *how* a tick is triggered differs between them. In both
 * cases the interval/frame is only ever a *trigger* to re-read the actual
 * current time — never an accumulator (`previous + 1000ms` repeated
 * addition would drift; reading `Date.now()` fresh on every tick cannot).
 */
function createClockStore(startTicking: (notify: () => void) => () => void) {
  let now = Date.now();
  let stopTicking: (() => void) | null = null;
  const listeners = new Set<() => void>();

  function notify() {
    now = Date.now();
    listeners.forEach((listener) => listener());
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "visible") notify();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (stopTicking === null) {
        stopTicking = startTicking(notify);
        document.addEventListener("visibilitychange", handleVisibilityChange);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && stopTicking !== null) {
          stopTicking();
          stopTicking = null;
          document.removeEventListener("visibilitychange", handleVisibilityChange);
        }
      };
    },
    getSnapshot() {
      return now;
    },
  };
}

function startRafTicking(notify: () => void): () => void {
  let frame = requestAnimationFrame(function loop() {
    notify();
    frame = requestAnimationFrame(loop);
  });
  return () => cancelAnimationFrame(frame);
}

function startIntervalTicking(intervalMs: number) {
  return (notify: () => void): (() => void) => {
    notify(); // Read the real current time immediately — don't wait a full interval for the first snapshot.
    const handle = setInterval(notify, intervalMs);
    return () => clearInterval(handle);
  };
}

export const sharedClockStore = createClockStore(startRafTicking);

/** ~1x/second — see the module comment above. */
export const wallClockStore = createClockStore(startIntervalTicking(1000));

/** Used when a consumer isn't currently running — a static, unchanging snapshot. */
export const idleClockSubscribe = () => () => {};
export const idleClockSnapshot = () => 0;
export const serverClockSnapshot = () => 0;
