/**
 * Geometry for the Countdown Timer's progress ring and the marker that sits
 * on its moving end. Pure: no React, no DOM.
 *
 * The ring is a circle in a 200×200 viewBox whose SVG is rotated -90°, so
 * path length 0 is 12 o'clock and the visible arc runs clockwise from there
 * to `remainingFraction` of the way round. The marker therefore sits at
 * angle `2π × remainingFraction` in the circle's own (un-rotated)
 * coordinates, which is exactly where the visible arc ends.
 */
export const COUNTDOWN_RING_CENTER = 100;

/** remainingMs / durationMs, clamped to [0, 1]; 0 when there is no duration. */
export function countdownRemainingFraction(remainingMs: number, durationMs: number): number {
  if (!(durationMs > 0) || !Number.isFinite(remainingMs)) return 0;
  return Math.min(1, Math.max(0, remainingMs / durationMs));
}

/** The point at the moving end of the arc, in the ring's un-rotated SVG coordinates. */
export function countdownRingTip(remainingFraction: number, radius: number): { x: number; y: number } {
  const angle = 2 * Math.PI * remainingFraction;
  return {
    x: COUNTDOWN_RING_CENTER + radius * Math.cos(angle),
    y: COUNTDOWN_RING_CENTER + radius * Math.sin(angle),
  };
}

/** The marker shows only while some time remains; at zero the ring reads as empty. */
export function shouldShowCountdownRingMarker(remainingMs: number, durationMs: number, isCompleted: boolean): boolean {
  return !isCompleted && durationMs > 0 && remainingMs > 0;
}
