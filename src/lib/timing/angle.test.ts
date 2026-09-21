import { describe, expect, it } from "vitest";
import { degreesFromFraction } from "./angle";

describe("degreesFromFraction", () => {
  it("maps 0 to 0°", () => {
    expect(degreesFromFraction(0)).toBe(0);
  });

  it("maps quarter/half/three-quarter progress to 90°/180°/270°", () => {
    expect(degreesFromFraction(0.25)).toBeCloseTo(90);
    expect(degreesFromFraction(0.5)).toBeCloseTo(180);
    expect(degreesFromFraction(0.75)).toBeCloseTo(270);
  });

  it("wraps a fraction of exactly 1 back to 0°, not 360°", () => {
    expect(degreesFromFraction(1)).toBe(0);
  });

  it("wraps a fraction greater than 1 the same way a fresh cycle would", () => {
    expect(degreesFromFraction(1.25)).toBeCloseTo(90);
    expect(degreesFromFraction(2.5)).toBeCloseTo(180);
  });

  it("wraps a negative fraction into the same [0, 360) range", () => {
    expect(degreesFromFraction(-0.25)).toBeCloseTo(270);
  });

  it("normalizes non-finite input to 0° rather than propagating NaN", () => {
    expect(degreesFromFraction(NaN)).toBe(0);
    expect(degreesFromFraction(Infinity)).toBe(0);
    expect(degreesFromFraction(-Infinity)).toBe(0);
  });
});
