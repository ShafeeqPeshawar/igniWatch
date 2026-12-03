import { describe, expect, it } from "vitest";
import { countdownRemainingFraction, countdownRingTip, shouldShowCountdownRingMarker } from "./countdown-ring";

const R = 92;

describe("countdownRemainingFraction", () => {
  it("is remaining / duration", () => {
    expect(countdownRemainingFraction(30_000, 60_000)).toBe(0.5);
    expect(countdownRemainingFraction(60_000, 60_000)).toBe(1);
  });
  it("clamps to [0, 1] and is 0 without a duration", () => {
    expect(countdownRemainingFraction(-5, 60_000)).toBe(0);
    expect(countdownRemainingFraction(90_000, 60_000)).toBe(1);
    expect(countdownRemainingFraction(1_000, 0)).toBe(0);
    expect(countdownRemainingFraction(Number.NaN, 60_000)).toBe(0);
  });
});

describe("countdownRingTip", () => {
  // Un-rotated coordinates: angle 0 is 3 o'clock; after the SVG's -90° turn it is 12 o'clock.
  it.each([
    [1, 100 + R, 100],
    [0.75, 100, 100 - R],
    [0.5, 100 - R, 100],
    [0.25, 100, 100 + R],
    [0, 100 + R, 100],
  ])("fraction %s -> (%s, %s)", (fraction, x, y) => {
    const tip = countdownRingTip(fraction, R);
    expect(tip.x).toBeCloseTo(x, 9);
    expect(tip.y).toBeCloseTo(y, 9);
  });

  it("matches the end of the visible arc drawn by the dash offset", () => {
    // Visible arc length = C − dashOffset = C × fraction, so the end angle is 2π × fraction.
    const fraction = 0.37;
    const circumference = 2 * Math.PI * R;
    const visible = circumference - circumference * (1 - fraction);
    const angle = visible / R;
    const tip = countdownRingTip(fraction, R);
    expect(tip.x).toBeCloseTo(100 + R * Math.cos(angle), 9);
    expect(tip.y).toBeCloseTo(100 + R * Math.sin(angle), 9);
  });
});

describe("shouldShowCountdownRingMarker", () => {
  it("shows while time remains (running, paused, freshly reset)", () => {
    expect(shouldShowCountdownRingMarker(60_000, 60_000, false)).toBe(true);
    expect(shouldShowCountdownRingMarker(1, 60_000, false)).toBe(true);
  });
  it("hides at zero, when finished, and without a duration", () => {
    expect(shouldShowCountdownRingMarker(0, 60_000, false)).toBe(false);
    expect(shouldShowCountdownRingMarker(0, 60_000, true)).toBe(false);
    expect(shouldShowCountdownRingMarker(5_000, 60_000, true)).toBe(false);
    expect(shouldShowCountdownRingMarker(5_000, 0, false)).toBe(false);
  });
});
