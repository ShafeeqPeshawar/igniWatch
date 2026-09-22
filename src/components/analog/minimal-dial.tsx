type MinimalDialProps = {
  cx: number;
  cy: number;
  radius: number;
};

// Precisely the four cardinal positions — 12/3/6/9 for a civil clock,
// 60/15/30/45 for the stopwatch — the same angle set PrecisionDial's main
// numerals already sit at (see precision-analog-clock.tsx /
// precision-analog-stopwatch.tsx), just without any numeral label. This is
// Minimal's entire dial vocabulary: no minor ticks, no numerals, no
// per-instrument variant — one fixed four-marker ring shared unchanged by
// both faces (see docs/UI-UX.md, "Minimal face").
const MARKER_ANGLES = [0, 90, 180, 270];

// Short and clean — noticeably shorter than Precision's own major ticks
// (radius * 0.18), closer to (but a touch longer/stronger than) its minor
// ticks (radius * 0.05 at 0.6 stroke, drawn at 40% opacity). A full-opacity
// stroke-foreground-muted at a modest weight reads as "deliberate" rather
// than "leftover" against the dial's large negative space, without
// competing with the hands for visual weight.
//
// Strengthened slightly in the 6E3.1 refinement pass (length ~8.1 -> ~10,
// stroke 1.25 -> 1.5) — human review found the original markers too faint
// for confident visual anchoring against the dial's large negative space.
// Still deliberately short and still exactly four: this is a weight
// adjustment, not a shift toward Precision's tick density.
const MARKER_LENGTH_RATIO = 0.111;
const MARKER_STROKE_WIDTH = 1.5;

const RIM_STROKE_WIDTH = 1.5;

/**
 * Minimal's static background: a plain outer rim plus four short cardinal
 * markers — deliberately the entire dial. No minor tick ring, no numerals,
 * no per-instrument variant prop. This is intentionally NOT a generalized
 * version of PrecisionDial (see docs/ARCHITECTURE.md, "PrecisionDial
 * generalization decision" from the Phase 6E1 planning report):
 * Precision's tick generation (60/30 count, major-every-N rhythm, numeral
 * placement) and Minimal's fixed four-marker system are different *rules*,
 * not the same rule with different parameters, so a single configurable
 * primitive would only add a prop surface neither caller would fully use.
 * The one genuinely identical piece — the outer rim circle — is small
 * enough (one `<circle>`) that duplicating it here is simpler and safer
 * than extracting a shared `DialShell` that risks touching the
 * already-approved, frozen `PrecisionDial` output.
 *
 * Purely decorative: rendered inside an `aria-hidden` SVG by its caller
 * (see minimal-analog-stopwatch.tsx / minimal-analog-clock.tsx) — this
 * component adds no accessibility tree of its own, exactly like
 * PrecisionDial.
 */
export function MinimalDial({ cx, cy, radius }: MinimalDialProps) {
  const markerLength = radius * MARKER_LENGTH_RATIO;
  const innerRadius = radius - markerLength;

  const markers = MARKER_ANGLES.map((angle) => (
    <line
      key={angle}
      x1={cx}
      y1={cy - radius}
      x2={cx}
      y2={cy - innerRadius}
      strokeWidth={MARKER_STROKE_WIDTH}
      className="stroke-foreground-muted"
      transform={`rotate(${angle} ${cx} ${cy})`}
    />
  ));

  return (
    <>
      <circle cx={cx} cy={cy} r={radius} fill="none" strokeWidth={RIM_STROKE_WIDTH} className="stroke-foreground-muted/50" />
      {markers}
    </>
  );
}
