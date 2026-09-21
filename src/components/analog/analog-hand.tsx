type AnalogHandProps = {
  /** Degrees, in the convention documented in lib/timing/angle.ts (0° = 12 o'clock, clockwise). */
  angleDeg: number;
  length: number;
  strokeWidth: number;
  className?: string;
  originX?: number;
  originY?: number;
  /**
   * A short counterweight/tail extending behind the center, opposite the
   * hand's main direction — the human-reviewed refinement that gives the
   * main sweep hand "a stronger relationship to the center pin" instead of
   * reading as a plain clock second hand (see docs/UI-UX.md). Optional and
   * deliberately not used by every hand: the subdial hand stays without
   * one, so the two hands remain visually distinct rather than equally
   * dominant.
   */
  tailLength?: number;
};

/**
 * A single rotated hand — shared by every analog face this design system
 * will ever need (the stopwatch's main sweep hand and 30-minute subdial
 * hand today; the analog clock's hour/minute/second hands from Phase 6D).
 * It is a plain SVG line from a center point, rotated by `angleDeg` around
 * that same point: `rotate(angleDeg, cx, cy)` is already clockwise-positive
 * in SVG, and this line's un-rotated resting state already points straight
 * up (negative-y from its origin), so no extra offset is needed to match
 * the app-wide "0° = 12 o'clock, clockwise" convention.
 *
 * The optional tail is drawn inside the same rotated group as the main
 * shaft, sharing one `transform`, so the two segments are always exactly
 * co-linear and opposite — never two independently-positioned pieces that
 * could drift apart.
 *
 * Purely presentational — it has no notion of what `angleDeg` means or
 * where it came from; that's entirely the caller's job (see
 * lib/timing/analog-stopwatch.ts and lib/timing/clock-hands.ts).
 */
export function AnalogHand({
  angleDeg,
  length,
  strokeWidth,
  className,
  originX = 100,
  originY = 100,
  tailLength,
}: AnalogHandProps) {
  return (
    <g transform={`rotate(${angleDeg} ${originX} ${originY})`}>
      <line x1={originX} y1={originY} x2={originX} y2={originY - length} strokeWidth={strokeWidth} strokeLinecap="round" className={className} />
      {tailLength !== undefined && (
        <line
          x1={originX}
          y1={originY}
          x2={originX}
          y2={originY + tailLength}
          strokeWidth={Math.max(1, strokeWidth * 0.75)}
          strokeLinecap="round"
          className={className}
        />
      )}
    </g>
  );
}
