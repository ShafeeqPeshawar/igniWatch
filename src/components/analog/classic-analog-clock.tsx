import { getClockHandAngles } from "@/lib/timing/clock-hands";
import { AnalogHand } from "./analog-hand";
import { ClassicHand } from "./classic-hand";
import { ClassicDial } from "./classic-dial";

const CENTER = 100;
const RADIUS = 90;

// Numeral radius chosen to clear the full 60-tick minute track's major-tick
// inner edge (radius - radius*0.12 = 79.2) with a comfortable margin, and
// to clear every hand's tip below (the longest, the second hand, reaches
// 58 — a 12-unit gap to the numeral ring).
const NUMERAL_RADIUS = 70;

// The complete 1-12 civil-clock numeral ring, evenly spaced at 30°
// increments — Classic's defining visual feature (see
// docs/ARCHITECTURE.md, Phase 6E4), unlike Precision's 12/3/6/9-only ring
// or Minimal's numeral-free markers.
const CLOCK_NUMERALS = Array.from({ length: 12 }, (_, index) => {
  const hour = index === 0 ? 12 : index;
  return { label: String(hour), angleDeg: index * 30 };
});

// Traditional tapered hour/minute hands (ClassicHand, a filled polygon —
// see that module's own doc comment for why this isn't AnalogHand with an
// extra option), shorter and narrower than each other for a clear,
// familiar hierarchy — restrained, not ornate.
const HOUR_HAND_LENGTH = 40;
const HOUR_HAND_BASE_WIDTH = 4;

const MINUTE_HAND_LENGTH = 54;
const MINUTE_HAND_BASE_WIDTH = 2.5;

// The second hand stays a plain, thin AnalogHand — a traditional analog
// clock's second hand is conventionally a simple straight baton, not
// tapered; tapering is reserved for the hour/minute pair. A small
// counterweight tail keeps it visually anchored without competing with
// the hour/minute hands for attention.
const SECOND_HAND_LENGTH = 58;
const SECOND_HAND_STROKE_WIDTH = 1.25;
const SECOND_HAND_TAIL_LENGTH = 10;

// A small two-part pivot — a neutral outer ring anchoring an accent core —
// intentionally not identical to Precision's own two-layer hub (smaller
// outer ring, larger inner core here) while keeping the same restrained
// "two-part traditional pivot" concept the Phase 6E1 report allowed for.
const HUB_OUTER_RADIUS = 4;
const HUB_OUTER_STROKE_WIDTH = 1;
const HUB_INNER_RADIUS = 2.25;

type ClassicAnalogClockProps = {
  /** 0-23 — reduces onto the 12-hour dial automatically, see getClockHandAngles. */
  hour: number;
  /** 0-59 */
  minute: number;
  /** 0-59, may be fractional for a smooth continuous sweep — see lib/timing/clock-hands.ts. */
  second: number;
};

/**
 * The Classic analog World Clock face — a traditional, numeral-led civil
 * clock, first built in Phase 6E4: a complete 1-12 numeral ring, a full
 * 60-tick minute track with 12 stronger hour markers aligned to the
 * numerals, tapered hour/minute hands, and a plain thin second hand.
 * Deliberately distinct from both PrecisionAnalogClock (dense 60-tick
 * scale, only 4 numerals, thin uniform hands) and MinimalAnalogClock (no
 * numerals, four bare markers, thin uniform hands, no tail) — see
 * docs/UI-UX.md, "Classic face" for the full personality comparison.
 *
 * Purely presentational and domain-neutral, exactly like
 * PrecisionAnalogClock/MinimalAnalogClock: takes already-resolved civil
 * time parts and derives every hand angle via the same, completely
 * unmodified `getClockHandAngles` (lib/timing/clock-hands.ts) — no new
 * timing geometry, no knowledge of time zones or `Date` objects, no
 * import from lib/timezone.
 *
 * The whole face is decorative: root `<svg>` is `aria-hidden`, no digital
 * text of its own — the caller pairs it with the same accessible digital
 * companion Precision/Minimal already use (see docs/ACCESSIBILITY.md).
 */
export function ClassicAnalogClock({ hour, minute, second }: ClassicAnalogClockProps) {
  const angles = getClockHandAngles({ hour, minute, second });

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-full w-full">
      <ClassicDial cx={CENTER} cy={CENTER} radius={RADIUS} numerals={CLOCK_NUMERALS} numeralRadius={NUMERAL_RADIUS} />

      <ClassicHand
        angleDeg={angles.hourDeg}
        length={HOUR_HAND_LENGTH}
        baseWidth={HOUR_HAND_BASE_WIDTH}
        className="fill-foreground stroke-foreground"
        originX={CENTER}
        originY={CENTER}
      />
      <ClassicHand
        angleDeg={angles.minuteDeg}
        length={MINUTE_HAND_LENGTH}
        baseWidth={MINUTE_HAND_BASE_WIDTH}
        className="fill-foreground stroke-foreground"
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

      <circle cx={CENTER} cy={CENTER} r={HUB_OUTER_RADIUS} className="fill-background stroke-foreground-muted" strokeWidth={HUB_OUTER_STROKE_WIDTH} />
      <circle cx={CENTER} cy={CENTER} r={HUB_INNER_RADIUS} className="fill-analog-accent" />
    </svg>
  );
}
