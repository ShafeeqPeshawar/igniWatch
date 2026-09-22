import { getStopwatchMinuteSubdialAngleDeg, getStopwatchSecondHandAngleDeg } from "@/lib/timing/analog-stopwatch";
import { AnalogHand } from "./analog-hand";
import { MinimalDial } from "./minimal-dial";

const CENTER = 100;
const RADIUS = 90;

// Thin and restrained — noticeably lighter than Precision's main sweep
// hand (length 58, stroke 2, plus a counterweight tail). No numerals exist
// on this dial to collide with, so the hand can safely use the dial's
// near-full radius; the calmer feel here comes from stroke weight and the
// deliberate absence of a tail, not from a shorter reach.
//
// Stroke nudged up slightly in the 6E3.1 refinement (1.25 -> 1.5) — human
// review found the original too thin to carry an otherwise sparse,
// subdial-free face on its own. Still deliberately short of Precision's
// mechanical weight (stroke 2, plus a tail); length and the absent tail
// are unchanged.
const HAND_LENGTH = 60;
const HAND_STROKE_WIDTH = 1.5;

// r nudged up slightly in the 6E3.1 refinement (3 -> 3.5) for a touch more
// visual anchoring — still a single flat dot, still deliberately smaller
// and simpler than Precision's two-layer hub.
const HUB_RADIUS = 3.5;

// The 6E3.2 minute-subdial prototype: the same conceptual lower-dial
// position Precision's own subdial uses (SUBDIAL_CENTER_Y = 136 there
// too), for instrument balance, but a smaller radius (20 vs Precision's
// 25) and a far quieter treatment throughout — this is not a restoration
// of Precision's subdial, it's a Minimal-specific instrument detail. See
// the component doc comment below for the full reasoning.
const SUBDIAL_CENTER_Y = 136;
const SUBDIAL_RADIUS = 20;

// An almost-invisible-until-you-look outline: no fill, a thin stroke at
// low opacity — quieter than Precision's own subdial rim
// (stroke-foreground-muted/30 at width 1).
const SUBDIAL_OUTLINE_STROKE_WIDTH = 0.75;

// Exactly three restrained markers (10/20/30 minutes), no numerals, no
// minor ticks between them — deliberately far sparser than Precision's
// full 30-tick subdial ring. Angles mirror getStopwatchMinuteSubdialAngleDeg's
// own convention (0deg = top = the 30/wrap position, matching Precision's
// existing SUBDIAL_NUMERALS placement in precision-analog-stopwatch.tsx):
// 0 = "30", 120 = "10", 240 = "20". No label is rendered for any of them —
// this first prototype tests the sparsest version, per the explicit
// instruction not to add MIN/numeral text yet.
const SUBDIAL_MARKER_ANGLES = [0, 120, 240];
const SUBDIAL_MARKER_LENGTH = 2.5;
const SUBDIAL_MARKER_STROKE_WIDTH = 1;

// A thin, muted (never accent) hand — the orange/selected accent stays
// reserved for the main sweep hand and center hub, so the subdial reads
// as a quiet secondary instrument rather than competing for attention.
const SUBDIAL_HAND_LENGTH = SUBDIAL_RADIUS * 0.65;
const SUBDIAL_HAND_STROKE_WIDTH = 1;

const SUBDIAL_CENTER_RADIUS = 1;

type MinimalAnalogStopwatchProps = {
  elapsedMs: number;
};

/**
 * The Minimal analog stopwatch face — first built in Phase 6E3 as a
 * single sweep hand with no subdial; that subdial-free version read as
 * too visually empty to communicate "stopwatch" on its own human review
 * (Phase 6E3.1: markers/hand/hub were each strengthened once, but the
 * face still didn't read as a chronograph with only one hand). Phase
 * 6E3.2 adds a restrained, Minimal-specific minute subdial as a second
 * prototype — NOT a restoration of Precision's subdial, which is denser
 * (a full 30-tick ring, three labeled numerals, a "MIN" caption, and its
 * own two-tone stroke hierarchy). This one is deliberately far quieter:
 * an almost-invisible outline, three unlabeled markers, and a thin
 * foreground-muted hand with no tail and no numerals of any kind — the
 * hand's position plus the digital companion beneath it are what convey
 * meaning, not a labeled scale. The intended reading hierarchy is (1) the
 * main sweep hand, (2) the overall dial, (3) the digital elapsed-time
 * companion, and only then (4) the subdial as a subtle instrument detail
 * — it must never compete with the main sweep hand for attention.
 *
 * Reads the *same* `elapsedMs` the digital display and Precision face
 * already read, via the same, completely unmodified
 * `getStopwatchSecondHandAngleDeg`/`getStopwatchMinuteSubdialAngleDeg`
 * (lib/timing/analog-stopwatch.ts) — no new timing geometry, no
 * independent state, no clock/store subscription of its own. Purely a
 * function of its prop, exactly like PrecisionAnalogStopwatch.
 *
 * The whole face is decorative: root `<svg>` is `aria-hidden`, no digital
 * text of its own (see docs/ACCESSIBILITY.md, "analog cannot be the only
 * representation of time").
 */
export function MinimalAnalogStopwatch({ elapsedMs }: MinimalAnalogStopwatchProps) {
  const secondHandDeg = getStopwatchSecondHandAngleDeg(elapsedMs);
  const subdialHandDeg = getStopwatchMinuteSubdialAngleDeg(elapsedMs);

  const subdialMarkers = SUBDIAL_MARKER_ANGLES.map((angle) => (
    <line
      key={angle}
      x1={CENTER}
      y1={SUBDIAL_CENTER_Y - SUBDIAL_RADIUS}
      x2={CENTER}
      y2={SUBDIAL_CENTER_Y - SUBDIAL_RADIUS + SUBDIAL_MARKER_LENGTH}
      strokeWidth={SUBDIAL_MARKER_STROKE_WIDTH}
      className="stroke-foreground-muted/60"
      transform={`rotate(${angle} ${CENTER} ${SUBDIAL_CENTER_Y})`}
    />
  ));

  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="h-full w-full">
      <MinimalDial cx={CENTER} cy={CENTER} radius={RADIUS} />

      {/* The minute subdial: a near-invisible outline, three unlabeled
          markers, and a thin muted hand — deliberately quieter than
          everything else on this face. No fill, no shadow, no double
          ring, no decorative border. */}
      <circle
        cx={CENTER}
        cy={SUBDIAL_CENTER_Y}
        r={SUBDIAL_RADIUS}
        fill="none"
        strokeWidth={SUBDIAL_OUTLINE_STROKE_WIDTH}
        className="stroke-foreground-muted/25"
      />
      {subdialMarkers}
      <AnalogHand
        angleDeg={subdialHandDeg}
        length={SUBDIAL_HAND_LENGTH}
        strokeWidth={SUBDIAL_HAND_STROKE_WIDTH}
        className="stroke-foreground-muted"
        originX={CENTER}
        originY={SUBDIAL_CENTER_Y}
      />
      <circle cx={CENTER} cy={SUBDIAL_CENTER_Y} r={SUBDIAL_CENTER_RADIUS} className="fill-foreground-muted" />

      <AnalogHand
        angleDeg={secondHandDeg}
        length={HAND_LENGTH}
        strokeWidth={HAND_STROKE_WIDTH}
        className="stroke-analog-accent"
        originX={CENTER}
        originY={CENTER}
      />

      {/* A single accent-filled dot — deliberately not Precision's
          two-layer hub (no outer ring, no background/stroke layer). */}
      <circle cx={CENTER} cy={CENTER} r={HUB_RADIUS} className="fill-analog-accent" />
    </svg>
  );
}
