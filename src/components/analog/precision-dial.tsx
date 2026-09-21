type DialNumeral = {
  label: string;
  /** Degrees, in the convention documented in lib/timing/angle.ts (0° = 12 o'clock, clockwise). */
  angleDeg: number;
};

type PrecisionDialProps = {
  cx: number;
  cy: number;
  radius: number;
  /**
   * "main" — the full 60-tick instrument dial: fine 1-second minor ticks
   * with a clearly stronger 5-second major tick. "subdial" — the same
   * technique at reduced density, size, and weight throughout, so it
   * reads as secondary to the main dial rather than a second full
   * instrument (docs/UI-UX.md, "the 30-minute subdial is visually
   * subordinate to the main dial").
   */
  variant?: "main" | "subdial";
  /**
   * Restrained orientation labels (e.g. "60"/"15"/"30"/"45" on the main
   * dial) — optional, and deliberately not a dense numeral ring; the
   * caller decides which labels (if any) a given dial needs, since that's
   * a face-content decision, not something this shared primitive should
   * assume (see precision-analog-stopwatch.tsx).
   */
  numerals?: DialNumeral[];
  /**
   * Explicit numeral placement, overriding the built-in default. The
   * correct radius depends on more than this dial's own geometry — it
   * also has to clear whatever hand sweeps past it and, on the subdial,
   * the main dial's own numerals above — so the assembling component
   * (precision-analog-stopwatch.tsx), which knows all of that, is
   * responsible for choosing it rather than this primitive guessing.
   */
  numeralRadius?: number;
  numeralFontSize?: number;
};

/** cx/cy/radius/angle → the (x, y) a numeral sits at, upright (not rotated with the tick it labels) — see the module comment on why this can't reuse the rotate-transform technique AnalogHand/the ticks themselves use. */
function numeralPosition(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
  const angleRad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.sin(angleRad),
    y: cy - radius * Math.cos(angleRad),
  };
}

/**
 * The Precision face's static background: an outer rim, tick marks, and
 * optional orientation numerals — built from the same rotate-around-center
 * technique `AnalogHand` uses for moving hands, applied to fixed marks
 * instead (numerals are the one exception — see `numeralPosition` above,
 * since rotating the text itself would leave the 3/9 o'clock labels
 * sideways). No gradients, shadows, faux-metal, or ornamental bezel — the
 * premium feel comes from geometry, spacing, and precision, not decoration
 * (docs/UI-UX.md, "Precision visual language"). Purely decorative:
 * rendered inside an `aria-hidden` SVG by its caller (see
 * precision-analog-stopwatch.tsx) — this component adds no accessibility
 * tree of its own.
 */
export function PrecisionDial({ cx, cy, radius, variant = "main", numerals, numeralRadius, numeralFontSize }: PrecisionDialProps) {
  const isMain = variant === "main";
  const tickCount = isMain ? 60 : 30;
  const majorEvery = isMain ? 5 : 10; // main: every 5 seconds. subdial: every 10 minutes (0/10/20 of 30).

  const minorLength = isMain ? radius * 0.05 : radius * 0.07;
  // Subdial major length trimmed slightly (0.22 -> 0.20) in review #3 to
  // open a touch more room between the tick ring and the subdial's own
  // numerals at their new radius — the main dial's tick geometry (the
  // isMain branch) is untouched, per that review's explicit "main dial is
  // approved" instruction.
  const majorLength = isMain ? radius * 0.18 : radius * 0.2;
  const minorStrokeWidth = isMain ? 0.6 : 0.5;
  const majorStrokeWidth = isMain ? 2 : 1.1;
  const minorStrokeClass = isMain ? "stroke-foreground-muted/40" : "stroke-foreground-muted/30";
  const majorStrokeClass = isMain ? "stroke-foreground-muted" : "stroke-foreground-muted/70";
  const rimStrokeClass = isMain ? "stroke-foreground-muted/50" : "stroke-foreground-muted/30";
  const rimStrokeWidth = isMain ? 1.5 : 1;

  const ticks = Array.from({ length: tickCount }, (_, index) => {
    const isMajor = index % majorEvery === 0;
    const angle = (index / tickCount) * 360;
    const tickLength = isMajor ? majorLength : minorLength;
    const innerRadius = radius - tickLength;
    return (
      <line
        key={index}
        x1={cx}
        y1={cy - radius}
        x2={cx}
        y2={cy - innerRadius}
        strokeWidth={isMajor ? majorStrokeWidth : minorStrokeWidth}
        className={isMajor ? majorStrokeClass : minorStrokeClass}
        transform={`rotate(${angle} ${cx} ${cy})`}
      />
    );
  });

  const resolvedNumeralRadius = numeralRadius ?? radius - majorLength - (isMain ? 9 : 6);
  const resolvedNumeralFontSize = numeralFontSize ?? (isMain ? 9 : 6);

  const numeralLabels = (numerals ?? []).map((numeral) => {
    const { x, y } = numeralPosition(cx, cy, resolvedNumeralRadius, numeral.angleDeg);
    return (
      <text
        key={numeral.label}
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={resolvedNumeralFontSize}
        className="fill-foreground-muted font-display"
      >
        {numeral.label}
      </text>
    );
  });

  return (
    <>
      <circle cx={cx} cy={cy} r={radius} fill="none" strokeWidth={rimStrokeWidth} className={rimStrokeClass} />
      {ticks}
      {numeralLabels}
    </>
  );
}
