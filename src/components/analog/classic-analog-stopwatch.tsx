import { getStopwatchMinuteSubdialAngleDeg, getStopwatchSecondHandAngleDeg } from "@/lib/timing/analog-stopwatch";
import { AnalogHand } from "./analog-hand";
import { ClassicHand } from "./classic-hand";
import { ClassicDial } from "./classic-dial";

const MAIN_CENTER = 100;
const MAIN_RADIUS = 90;

// See classic-analog-clock.tsx for the identical clearance reasoning
// (major-tick inner edge at 79.2; the longest hand below reaches 60).
const MAIN_NUMERAL_RADIUS = 70;

// A complete 12-position numeral ring, labeled in 5-second increments
// (5..60) rather than 1-12 — this is still Classic's "complete numeral
// ring" signature (one label per major tick, evenly spaced at 30°), just
// relabeled to stay meaningful for a 60-second sweep instead of a 12-hour
// clock; a bare "1..12" ring would misleadingly suggest hours on a
// stopwatch face. "60" (not "0") sits at the top, matching every other
// face's own "60/12, not 0" convention in this app.
const MAIN_NUMERALS = Array.from({ length: 12 }, (_, index) => {
  const seconds = index === 0 ? 60 : index * 5;
  return { label: String(seconds), angleDeg: index * 30 };
});

// Traditional tapered main sweep hand (ClassicHand) — Classic's hands are
// tapered on both instruments for one consistent family signature, unlike
// Precision/Minimal's plain-line hands everywhere. A short counterweight
// tail matches the chronograph convention Precision's own main hand
// already established, at a shorter length than Precision's (12.6) since
// this hand is already visually heavier via its taper.
const MAIN_HAND_LENGTH = 60;
const MAIN_HAND_BASE_WIDTH = 3;
const MAIN_HAND_TAIL_LENGTH = 10;

const SUBDIAL_CENTER_Y = 136;

// Between Minimal's radius (20, near-invisible) and Precision's (25, a
// full technical register) — Classic "can carry more information than
// Minimal" but is still its own, quieter composition, not a copy of
// Precision's subdial.
const SUBDIAL_RADIUS = 23;
const SUBDIAL_OUTLINE_STROKE_WIDTH = 1;

// Three restrained markers only, paired 1:1 with the subdial's own 10/20/30
// numerals — no additional minor ticks between them, keeping this a quiet
// secondary instrument rather than a second full dial (see docs/UI-UX.md,
// "Classic face"). Angles mirror getStopwatchMinuteSubdialAngleDeg's own
// convention (0deg = top = the 30/wrap position), the same convention
// Precision's and Minimal's subdials already use.
const SUBDIAL_MARKER_ANGLES = [0, 120, 240];
const SUBDIAL_MARKER_LENGTH = 3;
const SUBDIAL_MARKER_STROKE_WIDTH = 1;

const SUBDIAL_NUMERALS = [
  { label: "10", angleDeg: 120 },
  { label: "20", angleDeg: 240 },
  { label: "30", angleDeg: 0 },
];
const SUBDIAL_NUMERAL_RADIUS = 15;
const SUBDIAL_NUMERAL_FONT_SIZE = 5.5;

// A small "MIN" caption, same restrained treatment as Precision's own —
// included deliberately (not omitted, as Minimal's subdial is): Classic's
// subdial already carries three numerals, and Precision found a caption
// still added clarity even with numerals present; leaving it out here
// while Precision has it would read as an inconsistency rather than a
// considered choice (see docs/ARCHITECTURE.md, Phase 6E4 — "MIN-label
// decision").
const SUBDIAL_LABEL_OFFSET_Y = 6;
const SUBDIAL_LABEL_FONT_SIZE = 4.5;

// A thin, neutral (never accent) hand — matching the "neutral minute
// hand" direction; the subdial must stay clearly subordinate to the main
// sweep hand.
const SUBDIAL_HAND_LENGTH = SUBDIAL_RADIUS * 0.55;
const SUBDIAL_HAND_STROKE_WIDTH = 1.1;
const SUBDIAL_CENTER_RADIUS = 1.25;

// Same restrained two-part pivot as Classic's World Clock face, for one
// consistent Classic-family center treatment.
const HUB_OUTER_RADIUS = 4;
const HUB_OUTER_STROKE_WIDTH = 1;
const HUB_INNER_RADIUS = 2.25;

type ClassicAnalogStopwatchProps = {
  elapsedMs: number;
};

/**
 * The Classic analog stopwatch face — a traditional, numeral-led
 * chronograph, first built in Phase 6E4: a complete 12-position numeral
 * ring (labeled in 5-second increments, "5".."60"), a full 60-tick minute
 * track with 12 stronger major ticks aligned to the numerals, a tapered
 * main sweep hand with a short counterweight tail, and a small,
 * Classic-specific 30-minute subdial — distinct from Precision's denser
 * subdial and Minimal's numeral-free one (see docs/UI-UX.md, "Classic
 * face"). Unlike Minimal, Classic keeps a subdial by design: it "can
 * carry more information than Minimal" per the approved 6E1 direction.
 *
 * Reads the *same* `elapsedMs` the digital display, Precision, and
 * Minimal all read, via the same, completely unmodified
 * `getStopwatchSecondHandAngleDeg`/`getStopwatchMinuteSubdialAngleDeg`
 * (lib/timing/analog-stopwatch.ts) — no new timing geometry, no
 * independent state, no clock/store subscription of its own.
 *
 * The whole face is decorative: root `<svg>` is `aria-hidden`, no digital
 * text of its own (see docs/ACCESSIBILITY.md, "analog cannot be the only
 * representation of time").
 */
export function ClassicAnalogStopwatch({ elapsedMs }: ClassicAnalogStopwatchProps) {
  const secondHandDeg = getStopwatchSecondHandAngleDeg(elapsedMs);
  const subdialHandDeg = getStopwatchMinuteSubdialAngleDeg(elapsedMs);

  const subdialMarkers = SUBDIAL_MARKER_ANGLES.map((angle) => (
    <line
      key={angle}
      x1={MAIN_CENTER}
      y1={SUBDIAL_CENTER_Y - SUBDIAL_RADIUS}
      x2={MAIN_CENTER}
      y2={SUBDIAL_CENTER_Y - SUBDIAL_RADIUS + SUBDIAL_MARKER_LENGTH}
      strokeWidth={SUBDIAL_MARKER_STROKE_WIDTH}
      className="stroke-foreground-muted/70"
      transform={`rotate(${angle} ${MAIN_CENTER} ${SUBDIAL_CENTER_Y})`}
    />
  ));

  const subdialNumerals = SUBDIAL_NUMERALS.map((numeral) => {
    const angleRad = (numeral.angleDeg * Math.PI) / 180;
    const x = MAIN_CENTER + SUBDIAL_NUMERAL_RADIUS * Math.sin(angleRad);
    const y = SUBDIAL_CENTER_Y - SUBDIAL_NUMERAL_RADIUS * Math.cos(angleRad);
    return (
      <text
        key={numeral.label}
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={SUBDIAL_NUMERAL_FONT_SIZE}
        className="fill-foreground-muted font-display"
      >
        {numeral.label}
      </text>
    );
  });

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-full w-full">
      <ClassicDial cx={MAIN_CENTER} cy={MAIN_CENTER} radius={MAIN_RADIUS} numerals={MAIN_NUMERALS} numeralRadius={MAIN_NUMERAL_RADIUS} />

      {/* The Classic-specific minute subdial — see the module doc comment. */}
      <circle
        cx={MAIN_CENTER}
        cy={SUBDIAL_CENTER_Y}
        r={SUBDIAL_RADIUS}
        fill="none"
        strokeWidth={SUBDIAL_OUTLINE_STROKE_WIDTH}
        className="stroke-foreground-muted/40"
      />
      {subdialMarkers}
      {subdialNumerals}
      <text
        x={MAIN_CENTER}
        y={SUBDIAL_CENTER_Y + SUBDIAL_LABEL_OFFSET_Y}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={SUBDIAL_LABEL_FONT_SIZE}
        className="fill-foreground-muted/60 font-display tracking-wide"
      >
        MIN
      </text>
      <AnalogHand
        angleDeg={subdialHandDeg}
        length={SUBDIAL_HAND_LENGTH}
        strokeWidth={SUBDIAL_HAND_STROKE_WIDTH}
        className="stroke-foreground-muted"
        originX={MAIN_CENTER}
        originY={SUBDIAL_CENTER_Y}
      />
      <circle cx={MAIN_CENTER} cy={SUBDIAL_CENTER_Y} r={SUBDIAL_CENTER_RADIUS} className="fill-foreground-muted" />

      <ClassicHand
        angleDeg={secondHandDeg}
        length={MAIN_HAND_LENGTH}
        baseWidth={MAIN_HAND_BASE_WIDTH}
        tailLength={MAIN_HAND_TAIL_LENGTH}
        className="fill-analog-accent stroke-analog-accent"
        originX={MAIN_CENTER}
        originY={MAIN_CENTER}
      />

      <circle cx={MAIN_CENTER} cy={MAIN_CENTER} r={HUB_OUTER_RADIUS} className="fill-background stroke-foreground-muted" strokeWidth={HUB_OUTER_STROKE_WIDTH} />
      <circle cx={MAIN_CENTER} cy={MAIN_CENTER} r={HUB_INNER_RADIUS} className="fill-analog-accent" />
    </svg>
  );
}
