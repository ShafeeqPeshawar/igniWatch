type ClassicHandProps = {
  /** Degrees, in the convention documented in lib/timing/angle.ts (0° = 12 o'clock, clockwise). */
  angleDeg: number;
  length: number;
  /** Width of the hand's base (at the center pivot) — it tapers linearly to a point at the tip. */
  baseWidth: number;
  /**
   * Unlike AnalogHand (stroke-only, since it only ever renders `<line>`s),
   * this needs BOTH a fill class (for the tapered polygon) and a stroke
   * class (for the optional tail line) — pass both referencing the same
   * colour token, e.g. `"fill-foreground stroke-foreground"`. The unused
   * half of each pairing is harmless: a `<line>` never renders fill, and a
   * `<polygon>` with no `strokeWidth` set never renders a visible stroke.
   */
  className?: string;
  originX?: number;
  originY?: number;
  /** A short straight counterweight, opposite the hand's main direction — optional, matching AnalogHand's own tail convention. */
  tailLength?: number;
};

/**
 * A restrained tapered hand — Classic's traditional hour/minute
 * signature, distinguishing it from Precision's and Minimal's plain
 * straight-line hands (`AnalogHand`). `AnalogHand` only ever renders a
 * uniform-width `<line>`; a genuinely tapered shape needs a filled
 * `<polygon>` instead, which is different enough that adding it as an
 * option to `AnalogHand` would have meant branching that already-approved,
 * frozen primitive's rendering path for a need only Classic has (see
 * docs/ARCHITECTURE.md, Phase 6E4) — a small, separate primitive is the
 * smaller, safer change.
 *
 * Deliberately simple: a single triangle from the pivot to a point at the
 * tip (a "baton"/"dauphine"-style silhouette), not a multi-segment lozenge
 * or any ornamental cutout — see docs/UI-UX.md, "Classic face" for why a
 * simple taper was chosen over anything more decorative.
 *
 * Same rotation technique as `AnalogHand`: a single `<g transform="rotate(...)">`
 * around the whole shape (triangle plus optional tail), so both stay
 * exactly co-linear.
 */
export function ClassicHand({ angleDeg, length, baseWidth, className, originX = 100, originY = 100, tailLength }: ClassicHandProps) {
  const halfBase = baseWidth / 2;

  return (
    <g transform={`rotate(${angleDeg} ${originX} ${originY})`}>
      <polygon
        points={`${originX - halfBase},${originY} ${originX + halfBase},${originY} ${originX},${originY - length}`}
        className={className}
      />
      {tailLength !== undefined && (
        <line
          x1={originX}
          y1={originY}
          x2={originX}
          y2={originY + tailLength}
          strokeWidth={Math.max(1, halfBase)}
          strokeLinecap="round"
          className={className}
        />
      )}
    </g>
  );
}
