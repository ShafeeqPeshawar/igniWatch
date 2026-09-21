import { degreesFromFraction } from "./angle";

const SECOND_HAND_CYCLE_MS = 60_000;
const MINUTE_SUBDIAL_CYCLE_MS = 30 * 60_000;

/**
 * Mirrors `formatCountdownTime`'s `Math.max(0, ms)` convention (see
 * lib/timing/format.ts): elapsed time is never meaningfully negative in
 * this domain. A non-finite value (NaN/±Infinity) is normalized to 0
 * rather than being allowed to propagate into a broken SVG transform —
 * the same "safe rendering value over silent NaN" choice `degreesFromFraction`
 * itself makes.
 */
function safeElapsedMs(elapsedMs: number): number {
  return Number.isFinite(elapsedMs) ? Math.max(0, elapsedMs) : 0;
}

/**
 * Angle of the Precision analog stopwatch's main sweep (second) hand: one
 * full revolution every 60 real seconds, continuous — not a once-per-second
 * jump — because it's a pure function of `elapsedMs`, the same value the
 * existing digital display (`formatStopwatchTime`) and sweep ring already
 * read. There is no independent timing state here and no timer of any
 * kind; see docs/ARCHITECTURE.md ("the analog display must never become
 * the timing authority").
 */
export function getStopwatchSecondHandAngleDeg(elapsedMs: number): number {
  const ms = safeElapsedMs(elapsedMs);
  return degreesFromFraction((ms % SECOND_HAND_CYCLE_MS) / SECOND_HAND_CYCLE_MS);
}

/**
 * Angle of the Precision face's 30-minute subdial hand: one full
 * revolution every 30 real minutes, continuous, derived from the exact
 * same `elapsedMs` as the main hand above — never a second, independently
 * ticking value. The subdial's only job is showing *where within the
 * current 30-minute cycle* the stopwatch is; total elapsed time beyond
 * that (including whole hours) remains the digital companion's job, not
 * this dial's — see docs/ARCHITECTURE.md.
 */
export function getStopwatchMinuteSubdialAngleDeg(elapsedMs: number): number {
  const ms = safeElapsedMs(elapsedMs);
  return degreesFromFraction((ms % MINUTE_SUBDIAL_CYCLE_MS) / MINUTE_SUBDIAL_CYCLE_MS);
}
