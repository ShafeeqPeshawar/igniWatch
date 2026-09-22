import { getClockHandAngles } from "@/lib/timing/clock-hands";
import { AnalogHand } from "./analog-hand";
import { PrecisionDial } from "./precision-dial";

const CENTER = 100;
const DIAL_RADIUS = 90;
// Human review (6D4) found the 12/3/6/9 numerals too small/light relative
// to the tick ring — increased from the Stopwatch's own numeral font size
// (9) to 10, and the radius nudged in slightly (68 -> 67) to keep both
// the numeral-to-tick gap and the numeral-to-hand gap positive at the
// larger size (a bigger numeral occupies more radius on both sides of its
// center, so it doesn't simply get "more room" for free — see the second-
// hand note below). World-Clock-specific values only, passed explicitly
// to PrecisionDial; PrecisionDial's own defaults (and the Stopwatch's
// call, which doesn't override them) are untouched.
const NUMERAL_RADIUS = 67;
const NUMERAL_FONT_SIZE = 10;

// Hierarchy: hour shortest+thickest, minute longer+lighter, second
// longest+thinnest+accent — a restrained mechanical-clock convention, not
// the Stopwatch's single-prominent-hand model. Human review (6D4) found
// all three hands too short; lengthened, with hour landing in its full
// suggested range. Minute and second landed *below* their own suggested
// ranges (60-64 / 62-66): reaching the top of those would put the hand
// tip past the numeral ring's inner edge at the larger NUMERAL_FONT_SIZE
// above — a real geometric conflict between "bigger numerals" and "longer
// hands" at this dial radius, not an oversight. Collision-safety was
// prioritized over hitting the suggested numbers exactly; flagged for the
// next review to confirm this reads well at actual size.
const HOUR_HAND_LENGTH = 44;
const HOUR_HAND_STROKE_WIDTH = 3;

const MINUTE_HAND_LENGTH = 56;
const MINUTE_HAND_STROKE_WIDTH = 2.25;

const SECOND_HAND_LENGTH = 60;
const SECOND_HAND_STROKE_WIDTH = 1.5;
// Unchanged — human review approved the tail concept and didn't ask for a
// longer one; only the hand's own reach grew.
const SECOND_HAND_TAIL_LENGTH = 12;

// 12 at top (0°), not "0" — a civil clock's own natural convention,
// mirroring how the Stopwatch reads "60" at top rather than "0" for the
// same reason (see docs/UI-UX.md). Deliberately just these four, not a
// numeral for every hour — the same restraint as the Stopwatch's
// 60/15/30/45, never that stopwatch-specific set itself.
const CLOCK_NUMERALS = [
  { label: "12", angleDeg: 0 },
  { label: "3", angleDeg: 90 },
  { label: "6", angleDeg: 180 },
  { label: "9", angleDeg: 270 },
];

type PrecisionAnalogClockProps = {
  /** 0-23 — reduces onto the 12-hour dial automatically, see getClockHandAngles. */
  hour: number;
  /** 0-59 */
  minute: number;
  /** 0-59, may be fractional for a smooth continuous sweep — see lib/timing/clock-hands.ts. */
  second: number;
};

/**
 * The Precision analog World Clock face: a 12-hour civil-time dial with
 * hour/minute/second hands — deliberately NOT the Analog Stopwatch's face.
 * A civil clock and a stopwatch measure genuinely different things (see
 * docs/UI-UX.md): no 60/15/30/45 numerals, no 30-minute subdial, no
 * elapsed-time/register concept here. It reuses the exact same dial
 * radius, tick geometry (`PrecisionDial`'s `"main"` variant, completely
 * unmodified), and two-layer center hub as the approved Analog Stopwatch,
 * so the two faces read as the same Precision family — the numerals, the
 * absence of a subdial, and the three-hand hierarchy are what make this
 * recognizably a clock rather than a restyled stopwatch.
 *
 * Purely presentational and domain-neutral: takes already-resolved civil
 * time parts (never a timestamp or a timezone) and derives every hand
 * angle via the existing, unmodified `getClockHandAngles`
 * (`lib/timing/clock-hands.ts`, built in Phase 6B for exactly this).
 * Resolving an instant + IANA zone into these parts is the caller's job
 * (see `components/world-clock/analog-local-clock.tsx` and
 * `lib/timezone/zoned-clock-parts.ts`) — this component imports nothing
 * from `lib/timezone`, keeping the analog design system domain-neutral,
 * matching how `components/analog/` only ever imports from `lib/timing`.
 *
 * The whole face is decorative: the root `<svg>` is `aria-hidden`, with
 * no digital text of its own — the caller pairs it with an accessible
 * digital companion (see docs/ACCESSIBILITY.md, "analog cannot be the
 * only representation of time").
 */
export function PrecisionAnalogClock({ hour, minute, second }: PrecisionAnalogClockProps) {
  const angles = getClockHandAngles({ hour, minute, second });

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-full w-full">
      <PrecisionDial
        cx={CENTER}
        cy={CENTER}
        radius={DIAL_RADIUS}
        variant="main"
        numerals={CLOCK_NUMERALS}
        numeralRadius={NUMERAL_RADIUS}
        numeralFontSize={NUMERAL_FONT_SIZE}
      />

      <AnalogHand
        angleDeg={angles.hourDeg}
        length={HOUR_HAND_LENGTH}
        strokeWidth={HOUR_HAND_STROKE_WIDTH}
        className="stroke-foreground"
        originX={CENTER}
        originY={CENTER}
      />
      <AnalogHand
        angleDeg={angles.minuteDeg}
        length={MINUTE_HAND_LENGTH}
        strokeWidth={MINUTE_HAND_STROKE_WIDTH}
        className="stroke-foreground"
        originX={CENTER}
        originY={CENTER}
      />
      <AnalogHand
        angleDeg={angles.secondDeg}
        length={SECOND_HAND_LENGTH}
        strokeWidth={SECOND_HAND_STROKE_WIDTH}
        tailLength={SECOND_HAND_TAIL_LENGTH}
        className="stroke-analog-accent"
        originX={CENTER}
        originY={CENTER}
      />

      {/* Same restrained two-layer center hub as the Analog Stopwatch — a
          shared Precision-family detail, not itself what differentiates
          a clock from a stopwatch. */}
      <circle cx={CENTER} cy={CENTER} r={4.5} className="fill-background stroke-foreground-muted" strokeWidth={1.25} />
      <circle cx={CENTER} cy={CENTER} r={2} className="fill-analog-accent" />
    </svg>
  );
}
