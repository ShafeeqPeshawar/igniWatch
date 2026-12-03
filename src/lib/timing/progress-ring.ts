/**
 * Geometry for the progress rings around the Countdown, Pomodoro and
 * Digital Stopwatch digits, and the marker dot on each ring's moving end.
 * Pure: no React, no DOM.
 *
 * Every ring is a circle in a 200×200 viewBox whose SVG is rotated -90°, so
 * path length 0 is 12 o'clock and the visible arc runs clockwise from there
 * to `fraction` of the way round. The marker therefore sits at angle
 * `2π × fraction` in the circle's own (un-rotated) coordinates, which is
 * exactly where the visible arc ends.
 *
 * All three timers share these sizes, in viewBox units, so two rings drawn
 * at the same on-screen size have the same line and dot.
 */
export const PROGRESS_RING_CENTER = 100;
export const PROGRESS_RING_RADIUS = 92;
export const PROGRESS_RING_CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RING_RADIUS;
// 92 + half of 5 = 94.5: inside the 100-unit viewBox edge, so no clipping.
export const PROGRESS_RING_STROKE_WIDTH = 5;
// A little wider than the stroke so it reads as a marker, small enough that
// the digits stay the focus. 92 + 6.5 = 98.5, still inside the viewBox.
export const PROGRESS_RING_MARKER_RADIUS = 6.5;

/**
 * Multiplier for the stroke and marker of the Digital Stopwatch's ring.
 * Its ring is drawn round "MM:SS.CC" (8 characters) rather than "MM:SS"
 * (5), so at the same digit size it renders about 1.5× larger than the
 * Countdown/Pomodoro ring (448 vs 296 px on desktop, 278 vs 184 px on a
 * phone). Scaling its line and dot by the inverse keeps the on-screen
 * thickness and dot size the same as theirs next to equal-size digits.
 */
export const STOPWATCH_RING_LINE_SCALE = 0.66;

/** remainingMs / durationMs, clamped to [0, 1]; 0 when there is no duration. */
export function remainingProgressFraction(remainingMs: number, durationMs: number): number {
  if (!(durationMs > 0) || !Number.isFinite(remainingMs)) return 0;
  return Math.min(1, Math.max(0, remainingMs / durationMs));
}

export const STOPWATCH_SWEEP_MS = 60_000;

/** The Stopwatch ring's position within the current minute: [0, 1), wrapping every 60 s. */
export function stopwatchSweepFraction(elapsedMs: number): number {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0) return 0;
  return (elapsedMs % STOPWATCH_SWEEP_MS) / STOPWATCH_SWEEP_MS;
}

/** The stroke-dashoffset that leaves `fraction` of the ring visible. */
export function progressRingDashOffset(fraction: number): number {
  return PROGRESS_RING_CIRCUMFERENCE * (1 - fraction);
}

/** The point at the moving end of the arc, in the ring's un-rotated SVG coordinates. */
export function progressRingTip(fraction: number, radius: number = PROGRESS_RING_RADIUS): { x: number; y: number } {
  const angle = 2 * Math.PI * fraction;
  return {
    x: PROGRESS_RING_CENTER + radius * Math.cos(angle),
    y: PROGRESS_RING_CENTER + radius * Math.sin(angle),
  };
}

/** Countdown and Pomodoro: the marker shows only while some time remains; at zero the ring reads as empty. */
export function shouldShowRemainingMarker(remainingMs: number, durationMs: number, isCompleted: boolean): boolean {
  return !isCompleted && durationMs > 0 && remainingMs > 0;
}
