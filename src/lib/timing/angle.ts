/**
 * Shared angle convention for every analog timepiece face in igniWatch:
 * 0° = 12 o'clock, 90° = 3 o'clock, 180° = 6 o'clock, 270° = 9 o'clock,
 * increasing clockwise. Every hand-angle function (stopwatch sweep, minute
 * subdial, clock hands) expresses its result in this same convention, so a
 * single SVG `rotate(angleDeg, cx, cy)` transform means the same thing
 * everywhere it's used — see components/analog/analog-hand.tsx.
 *
 * `degreesFromFraction` is the one shared primitive behind all of them:
 * given how far through a repeating cycle a value is (0 = start of the
 * cycle, 1 = one full cycle), it returns the angle in the convention
 * above. Callers pass in raw, unwrapped progress (which may exceed 1, or
 * — defensively — be negative); this function does the wrapping via
 * modulo, once, in one place, rather than every caller wrapping its own
 * input differently.
 */
export function degreesFromFraction(fraction: number): number {
  if (!Number.isFinite(fraction)) return 0;
  // Double modulo handles a negative fraction correctly too (JS's `%` can
  // return a negative result for a negative operand), even though no
  // current caller is expected to pass one.
  const wrapped = ((fraction % 1) + 1) % 1;
  return wrapped * 360;
}
