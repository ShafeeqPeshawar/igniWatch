type ClassicNumeral = {
  label: string;
  /** Degrees, in the convention documented in lib/timing/angle.ts (0° = 12 o'clock, clockwise). */
  angleDeg: number;
};

type ClassicDialProps = {
  cx: number;
  cy: number;
  radius: number;
  /** Exactly 12 entries, at 30° increments — the caller supplies the labels (1-12 for a civil clock, 5-60 for the stopwatch), never this primitive. */
  numerals: ClassicNumeral[];
  /** See numeralPosition below — the correct radius depends on the caller's own hand lengths, so it isn't guessed here. */
  numeralRadius: number;
  numeralFontSize?: number;
};

/** Same technique as PrecisionDial's own private helper — a fresh, Classic-owned copy rather than a shared extraction (see the module doc comment below). */
function numeralPosition(cx: number, cy: number, radius: number, angleDeg: number): { x: number; y: number } {
  const angleRad = (angleDeg * Math.PI) / 180;
  return {
    x: cx + radius * Math.sin(angleRad),
    y: cy - radius * Math.cos(angleRad),
  };
}

const TICK_COUNT = 60;
const MAJOR_EVERY = 5; // one major tick per numeral position (12 total, at 30° increments).

// Quieter than Precision's main-dial minor ticks (radius * 0.05 at 0.6
// stroke, 40% opacity) — Classic's numerals, not its ticks, are the
// primary identity (see docs/UI-UX.md, "Classic face"). Opacity eased
// further in the 6E4.1 refinement (30% -> 20%, length/stroke unchanged) —
// human review found the minor ticks slightly too competitive with the
// (now-larger, see DEFAULT_NUMERAL_FONT_SIZE below) numerals; length and
// stroke width stay exactly as approved.
const MINOR_LENGTH_RATIO = 0.04;
const MINOR_STROKE_WIDTH = 0.5;
const MINOR_STROKE_CLASS = "stroke-foreground-muted/20";

// Shorter than Precision's own major ticks (radius * 0.18) — these read as
// restrained hour markers aligned with the numeral ring, not a technical
// instrument scale.
const MAJOR_LENGTH_RATIO = 0.12;
const MAJOR_STROKE_WIDTH = 1.5;

// A touch more visual presence than Minimal's rim (stroke-foreground-muted/50
// at 1.5) — still a single clean circle, no bevel/double ring/gradient.
const RIM_STROKE_WIDTH = 1.75;

// 6E4.1 refinement: 7 -> 8.5. Human review found 7 read as a secondary
// annotation rather than Classic's defining, numeral-led feature; radius
// stays exactly 70 (unchanged) — no collision appeared at the larger
// size, so the ring itself wasn't moved.
const DEFAULT_NUMERAL_FONT_SIZE = 8.5;

/**
 * Classic's static background: a full 60-tick minute track (12 stronger
 * hour markers aligned with the numeral ring, restrained minor ticks
 * between them) plus the complete 1-12 numeral ring itself — the
 * "traditional, numeral-led" identity distinguishing Classic from both
 * Precision (a dense 60-tick instrument scale with only 4 numerals) and
 * Minimal (four bare markers, no numerals at all). See docs/UI-UX.md,
 * "Classic face", for the full reasoning.
 *
 * Deliberately NOT a `variant` added to PrecisionDial and NOT routed
 * through MinimalDial — per the Phase 6E1 planning report's standing
 * "PrecisionDial generalization decision" (reaffirmed for Minimal in
 * Phase 6E3 and unchanged here): each face's tick/numeral rules are
 * different rules, not the same rule with different parameters, so a
 * single configurable primitive would only grow a prop surface no caller
 * fully uses. `numeralPosition` above is a fresh, Classic-owned copy of
 * the identical technique PrecisionDial's own private helper already
 * uses — not extracted into a shared utility yet, since Classic is its
 * first second use, not a third (see docs/ARCHITECTURE.md, Phase 6E4).
 *
 * Purely decorative: rendered inside an `aria-hidden` SVG by its caller
 * (see classic-analog-stopwatch.tsx / classic-analog-clock.tsx) — this
 * component adds no accessibility tree of its own, exactly like
 * PrecisionDial/MinimalDial.
 */
export function ClassicDial({ cx, cy, radius, numerals, numeralRadius, numeralFontSize = DEFAULT_NUMERAL_FONT_SIZE }: ClassicDialProps) {
  const minorLength = radius * MINOR_LENGTH_RATIO;
  const majorLength = radius * MAJOR_LENGTH_RATIO;

  const ticks = Array.from({ length: TICK_COUNT }, (_, index) => {
    const isMajor = index % MAJOR_EVERY === 0;
    const angle = (index / TICK_COUNT) * 360;
    const tickLength = isMajor ? majorLength : minorLength;
    const innerRadius = radius - tickLength;
    return (
      <line
        key={index}
        x1={cx}
        y1={cy - radius}
        x2={cx}
        y2={cy - innerRadius}
        strokeWidth={isMajor ? MAJOR_STROKE_WIDTH : MINOR_STROKE_WIDTH}
        className={isMajor ? "stroke-foreground-muted" : MINOR_STROKE_CLASS}
        transform={`rotate(${angle} ${cx} ${cy})`}
      />
    );
  });

  const numeralLabels = numerals.map((numeral) => {
    const { x, y } = numeralPosition(cx, cy, numeralRadius, numeral.angleDeg);
    return (
      <text
        key={numeral.label}
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={numeralFontSize}
        className="fill-foreground font-display"
      >
        {numeral.label}
      </text>
    );
  });

  return (
    <>
      <circle cx={cx} cy={cy} r={radius} fill="none" strokeWidth={RIM_STROKE_WIDTH} className="stroke-foreground-muted/60" />
      {ticks}
      {numeralLabels}
    </>
  );
}
