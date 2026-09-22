import { getStopwatchMinuteSubdialAngleDeg, getStopwatchSecondHandAngleDeg } from "@/lib/timing/analog-stopwatch";
import { AnalogHand } from "./analog-hand";
import { PrecisionDial } from "./precision-dial";

const MAIN_CENTER = 100;
const MAIN_RADIUS = 90;
const SUBDIAL_CENTER_Y = 136;
const SUBDIAL_RADIUS = 25;

// Shortened from the main dial's radius (was 0.76×) in review #2: at full
// length the hand tip sat only a few units from the "60" numeral at rest
// (elapsedMs = 0), reading as a collision. This, paired with pulling the
// numerals further out (MAIN_NUMERAL_RADIUS below), opens a clear gap
// between the hand's reach and the numeral ring at every position, not
// just 60 — see docs/UI-UX.md, "Human-review refinement #2".
const MAIN_HAND_LENGTH = 58;
const MAIN_HAND_TAIL_LENGTH = MAIN_RADIUS * 0.14;

// Sits between the (shortened) main hand's reach and the major ticks'
// inner edge (radius 90 - 90×0.18 ≈ 73.8) with a clear gap from both —
// the same radius for all four numerals, so they sit on one visually
// consistent ring rather than four independently-placed labels.
const MAIN_NUMERAL_RADIUS = 68;

// Shortened again in review #3 (was 0.5×) — at the tiny subdial scale,
// the earlier length still left too little breathing room around the "30"
// numeral at rest; this opens more room for the numeral-radius/font
// changes below without touching the subdial's own outer radius (which
// review #3 approved leaving alone, to protect the just-approved
// bottom-30-to-subdial clearance on the main dial).
const SUBDIAL_HAND_LENGTH = SUBDIAL_RADIUS * 0.4;
// Sits between the subdial hand's (shortened) reach and the subdial's own
// (slightly trimmed, see precision-dial.tsx) major ticks, mirroring the
// main dial's same hand-vs-numeral spacing problem and fix at a smaller
// scale. Pulled in slightly (was 16.5) to pair with the larger font size
// below while keeping both gaps positive.
const SUBDIAL_NUMERAL_RADIUS = 15.5;
const SUBDIAL_NUMERAL_FONT_SIZE = 6; // was 5 — a modest, explicitly-requested readability increase.

// Orientation labels for the main dial only — a stopwatch reads "60 at the
// top" (not "0"), distinguishing it at a glance from an ordinary clock
// face while the hand geometry itself is unaffected (0° is still 12
// o'clock; this is visual labeling only). Deliberately just these four,
// not a numeral for every 5-second mark — see docs/UI-UX.md.
const MAIN_DIAL_NUMERALS = [
  { label: "60", angleDeg: 0 },
  { label: "15", angleDeg: 90 },
  { label: "30", angleDeg: 180 },
  { label: "45", angleDeg: 270 },
];

// Restrained orientation numerals for the 30-minute register, added after
// the second human review confirmed the subdial needed them to actually
// be readable. "30" (not "0") labels the wrap point, matching the main
// dial's own "60, not 0" convention; every-5-minute values and "0" itself
// were deliberately left out to keep the subdial secondary and uncrowded.
// This "30" is the ONLY "30" inside the subdial (review #3 removed the
// separate "30 MIN" descriptor that used to duplicate it — see the "MIN"
// label below).
const SUBDIAL_NUMERALS = [
  { label: "10", angleDeg: 120 },
  { label: "20", angleDeg: 240 },
  { label: "30", angleDeg: 0 },
];

type PrecisionAnalogStopwatchProps = {
  elapsedMs: number;
};

/**
 * The Precision analog stopwatch face: a 60-second main sweep hand plus a
 * restrained 30-minute subdial (Phase 6A amendment), both derived from the
 * SAME `elapsedMs` the existing digital display (`StopwatchDisplay`) and
 * sweep ring already read — there is still only one timing authority (see
 * docs/ARCHITECTURE.md). This component holds no state and subscribes to
 * no clock/store of its own; `elapsedMs` is supplied by the caller exactly
 * like every other pure-from-props display in this codebase.
 *
 * The whole face is decorative/presentational: the root `<svg>` is
 * `aria-hidden`, and this component renders no digital text of its own —
 * `AnalogStopwatchDisplay` (stopwatch-display.tsx) pairs it with the
 * accessible digital companion, which remains the source of truth for
 * elapsed time (see docs/ACCESSIBILITY.md, "analog cannot be the only
 * representation of time").
 *
 * Refined across three human visual reviews (Phase 6C): review #1 added
 * the tick hierarchy, orientation numerals, counterweight tail, center
 * hub, and rim definition; review #2 fixed the resulting spatial
 * conflicts on the MAIN dial (the "60" numeral sitting in the resting
 * hand's path, the "30" numeral crowding the subdial) and added subdial
 * orientation numerals; review #3 approved the main dial outright and
 * made the minute subdial calmer and more legible — a shorter subdial
 * hand, a larger subdial numeral font, and one "MIN" caption (not "30
 * MIN", which duplicated the subdial's own "30" numeral) repositioned
 * away from both the numeral ring and the hand's resting path. See
 * docs/UI-UX.md for the full reasoning. No geometry function changed in
 * any review; every hand angle is still exactly what
 * lib/timing/analog-stopwatch.ts computes.
 */
export function PrecisionAnalogStopwatch({ elapsedMs }: PrecisionAnalogStopwatchProps) {
  const secondHandDeg = getStopwatchSecondHandAngleDeg(elapsedMs);
  const subdialHandDeg = getStopwatchMinuteSubdialAngleDeg(elapsedMs);

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-full w-full">
      <PrecisionDial
        cx={MAIN_CENTER}
        cy={MAIN_CENTER}
        radius={MAIN_RADIUS}
        variant="main"
        numerals={MAIN_DIAL_NUMERALS}
        numeralRadius={MAIN_NUMERAL_RADIUS}
      />

      <PrecisionDial
        cx={MAIN_CENTER}
        cy={SUBDIAL_CENTER_Y}
        radius={SUBDIAL_RADIUS}
        variant="subdial"
        numerals={SUBDIAL_NUMERALS}
        numeralRadius={SUBDIAL_NUMERAL_RADIUS}
        numeralFontSize={SUBDIAL_NUMERAL_FONT_SIZE}
      />
      {/* "MIN" only (not "30 MIN" — the "30" numeral above already carries
          that value; repeating it read as two competing "30" labels).
          Placed close to the subdial's own center, below the pivot: small
          enough to stay clearly secondary to the 10/20/30 scale, and below
          center specifically because the hand rests pointing UP (toward
          "30") at elapsedMs = 0 — the position furthest from that resting
          hand. Drawn before the hand (like the numerals above it), so the
          hand renders over it when it sweeps past, matching how every
          other dial element in this face relates to a hand. */}
      <text
        x={MAIN_CENTER}
        y={SUBDIAL_CENTER_Y + 6}
        textAnchor="middle"
        dominantBaseline="middle"
        fontSize={4.5}
        className="fill-foreground-muted/60 font-display tracking-wide"
      >
        MIN
      </text>
      <AnalogHand
        angleDeg={subdialHandDeg}
        length={SUBDIAL_HAND_LENGTH}
        strokeWidth={1.25}
        className="stroke-foreground-muted"
        originX={MAIN_CENTER}
        originY={SUBDIAL_CENTER_Y}
      />
      <circle cx={MAIN_CENTER} cy={SUBDIAL_CENTER_Y} r={1.5} className="fill-foreground-muted" />

      <AnalogHand
        angleDeg={secondHandDeg}
        length={MAIN_HAND_LENGTH}
        strokeWidth={2}
        tailLength={MAIN_HAND_TAIL_LENGTH}
        className="stroke-analog-accent"
        originX={MAIN_CENTER}
        originY={MAIN_CENTER}
      />

      {/* Two-layer center hub: a small neutral outer ring anchors the sweep
          hand, with a smaller accent core on top — a restrained upgrade
          from a single flat dot, not an ornamental jewel/crown. */}
      <circle cx={MAIN_CENTER} cy={MAIN_CENTER} r={4.5} className="fill-background stroke-foreground-muted" strokeWidth={1.25} />
      <circle cx={MAIN_CENTER} cy={MAIN_CENTER} r={2} className="fill-analog-accent" />
    </svg>
  );
}
