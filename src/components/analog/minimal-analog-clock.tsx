import { getClockHandAngles } from "@/lib/timing/clock-hands";
import { AnalogHand } from "./analog-hand";
import { MinimalDial } from "./minimal-dial";

const CENTER = 100;
const RADIUS = 90;

// A lighter, calmer hand system than Precision's mechanical hierarchy
// (hour 44/stroke 3, minute 56/stroke 2.25, second 60/stroke 1.5/tail 12)
// — same lengths, so switching Precision <-> Minimal doesn't resize the
// instrument, but every stroke is noticeably thinner and the second hand
// carries no counterweight tail, which is Minimal's defining signature
// (see docs/ARCHITECTURE.md, Phase 6E3). Human review (6E3.1) approved
// this proportion outright — left unchanged in this refinement pass.
const HOUR_HAND_LENGTH = 44;
const HOUR_HAND_STROKE_WIDTH = 1.75;

const MINUTE_HAND_LENGTH = 56;
const MINUTE_HAND_STROKE_WIDTH = 1.25;

const SECOND_HAND_LENGTH = 60;
const SECOND_HAND_STROKE_WIDTH = 1;

// r nudged up slightly in the 6E3.1 refinement (3 -> 3.5), matching the
// same hub-radius change applied to the Minimal Stopwatch — still a
// single flat dot, still deliberately simpler than Precision's two-layer
// hub.
const HUB_RADIUS = 3.5;

type MinimalAnalogClockProps = {
  /** 0-23 — reduces onto the 12-hour dial automatically, see getClockHandAngles. */
  hour: number;
  /** 0-59 */
  minute: number;
  /** 0-59, may be fractional for a smooth continuous sweep — see lib/timing/clock-hands.ts. */
  second: number;
};

/**
 * The Minimal analog World Clock face — a calmer sibling to
 * PrecisionAnalogClock, first built in Phase 6E3: MinimalDial's four bare
 * markers (no 12/3/6/9 numerals) plus a restrained three-hand system, with
 * no counterweight tail on the second hand (see MinimalDial's own comment
 * for why this isn't a generalized/configurable version of PrecisionDial).
 *
 * Purely presentational and domain-neutral, exactly like
 * PrecisionAnalogClock: takes already-resolved civil time parts and
 * derives every hand angle via the same, completely unmodified
 * `getClockHandAngles` (lib/timing/clock-hands.ts) — no new timing
 * geometry, no knowledge of time zones or `Date` objects, no import from
 * lib/timezone.
 *
 * The whole face is decorative: root `<svg>` is `aria-hidden`, no digital
 * text of its own — the caller pairs it with the same accessible digital
 * companion Precision already uses (see docs/ACCESSIBILITY.md).
 */
export function MinimalAnalogClock({ hour, minute, second }: MinimalAnalogClockProps) {
  const angles = getClockHandAngles({ hour, minute, second });

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-full w-full">
      <MinimalDial cx={CENTER} cy={CENTER} radius={RADIUS} />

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
        className="stroke-analog-accent"
        originX={CENTER}
        originY={CENTER}
      />

      {/* A single accent-filled dot — deliberately not Precision's
          two-layer hub. */}
      <circle cx={CENTER} cy={CENTER} r={HUB_RADIUS} className="fill-analog-accent" />
    </svg>
  );
}
