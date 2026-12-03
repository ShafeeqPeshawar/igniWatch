import { describe, expect, it } from "vitest";
import {
  PROGRESS_RING_CIRCUMFERENCE,
  PROGRESS_RING_MARKER_RADIUS,
  PROGRESS_RING_RADIUS,
  PROGRESS_RING_STROKE_WIDTH,
  progressRingDashOffset,
  progressRingTip,
  remainingProgressFraction,
  shouldShowRemainingMarker,
  STOPWATCH_RING_LINE_SCALE,
  stopwatchSweepFraction,
} from "./progress-ring";

const R = PROGRESS_RING_RADIUS;

describe("shared ring sizes", () => {
  it("keep the stroke and the marker inside the 200-unit viewBox", () => {
    expect(R + PROGRESS_RING_STROKE_WIDTH / 2).toBeLessThan(100);
    expect(R + PROGRESS_RING_MARKER_RADIUS).toBeLessThan(100);
    expect(PROGRESS_RING_MARKER_RADIUS * 2).toBeGreaterThan(PROGRESS_RING_STROKE_WIDTH);
  });
  it("scale the Stopwatch's line and dot together, keeping their proportions", () => {
    expect(STOPWATCH_RING_LINE_SCALE).toBeGreaterThan(0);
    expect(STOPWATCH_RING_LINE_SCALE).toBeLessThan(1);
    const stroke = PROGRESS_RING_STROKE_WIDTH * STOPWATCH_RING_LINE_SCALE;
    const marker = PROGRESS_RING_MARKER_RADIUS * STOPWATCH_RING_LINE_SCALE;
    expect(marker / stroke).toBeCloseTo(PROGRESS_RING_MARKER_RADIUS / PROGRESS_RING_STROKE_WIDTH, 9);
  });
});

describe("remainingProgressFraction", () => {
  it("is remaining / duration", () => {
    expect(remainingProgressFraction(30_000, 60_000)).toBe(0.5);
    expect(remainingProgressFraction(60_000, 60_000)).toBe(1);
  });
  it("clamps to [0, 1] and is 0 without a duration", () => {
    expect(remainingProgressFraction(-5, 60_000)).toBe(0);
    expect(remainingProgressFraction(90_000, 60_000)).toBe(1);
    expect(remainingProgressFraction(1_000, 0)).toBe(0);
    expect(remainingProgressFraction(Number.NaN, 60_000)).toBe(0);
  });
});

describe("stopwatchSweepFraction", () => {
  it("tracks the position within the minute and wraps every 60 s", () => {
    expect(stopwatchSweepFraction(0)).toBe(0);
    expect(stopwatchSweepFraction(15_000)).toBe(0.25);
    expect(stopwatchSweepFraction(59_999)).toBeCloseTo(0.99998, 5);
    expect(stopwatchSweepFraction(60_000)).toBe(0);
    expect(stopwatchSweepFraction(61_500)).toBe(0.025);
    expect(stopwatchSweepFraction(3_600_000 + 30_000)).toBe(0.5);
  });
  it("is 0 for invalid or negative input", () => {
    expect(stopwatchSweepFraction(-1)).toBe(0);
    expect(stopwatchSweepFraction(Number.NaN)).toBe(0);
  });
});

describe("progressRingDashOffset", () => {
  it("hides the arc at 0 and shows all of it at 1", () => {
    expect(progressRingDashOffset(0)).toBeCloseTo(PROGRESS_RING_CIRCUMFERENCE, 9);
    expect(progressRingDashOffset(1)).toBe(0);
    expect(progressRingDashOffset(0.25)).toBeCloseTo(PROGRESS_RING_CIRCUMFERENCE * 0.75, 9);
  });
});

describe("progressRingTip", () => {
  // Un-rotated coordinates: angle 0 is 3 o'clock; after the SVG's -90° turn it is 12 o'clock.
  it.each([
    [1, 100 + R, 100],
    [0.75, 100, 100 - R],
    [0.5, 100 - R, 100],
    [0.25, 100, 100 + R],
    [0, 100 + R, 100],
  ])("fraction %s -> (%s, %s)", (fraction, x, y) => {
    const tip = progressRingTip(fraction);
    expect(tip.x).toBeCloseTo(x, 9);
    expect(tip.y).toBeCloseTo(y, 9);
  });

  it("matches the end of the visible arc drawn by the dash offset", () => {
    const fraction = 0.37;
    const visible = PROGRESS_RING_CIRCUMFERENCE - progressRingDashOffset(fraction);
    const angle = visible / R;
    const tip = progressRingTip(fraction);
    expect(tip.x).toBeCloseTo(100 + R * Math.cos(angle), 9);
    expect(tip.y).toBeCloseTo(100 + R * Math.sin(angle), 9);
  });
});

describe("shouldShowRemainingMarker", () => {
  it("shows while time remains (running, paused, freshly reset)", () => {
    expect(shouldShowRemainingMarker(60_000, 60_000, false)).toBe(true);
    expect(shouldShowRemainingMarker(1, 60_000, false)).toBe(true);
  });
  it("hides at zero, when finished, and without a duration", () => {
    expect(shouldShowRemainingMarker(0, 60_000, false)).toBe(false);
    expect(shouldShowRemainingMarker(0, 60_000, true)).toBe(false);
    expect(shouldShowRemainingMarker(5_000, 60_000, true)).toBe(false);
    expect(shouldShowRemainingMarker(5_000, 0, false)).toBe(false);
  });
});
