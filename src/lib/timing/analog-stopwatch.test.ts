import { describe, expect, it } from "vitest";
import { getStopwatchMinuteSubdialAngleDeg, getStopwatchSecondHandAngleDeg } from "./analog-stopwatch";

describe("getStopwatchSecondHandAngleDeg", () => {
  it("starts at 0°", () => {
    expect(getStopwatchSecondHandAngleDeg(0)).toBe(0);
  });

  it("reaches 90°/180°/270° at 15/30/45 seconds", () => {
    expect(getStopwatchSecondHandAngleDeg(15_000)).toBeCloseTo(90);
    expect(getStopwatchSecondHandAngleDeg(30_000)).toBeCloseTo(180);
    expect(getStopwatchSecondHandAngleDeg(45_000)).toBeCloseTo(270);
  });

  it("is just below 360° at 59.999 seconds", () => {
    const angle = getStopwatchSecondHandAngleDeg(59_999);
    expect(angle).toBeLessThan(360);
    expect(angle).toBeGreaterThan(359.9);
  });

  it("wraps to exactly 0° at 60 seconds, not 360°", () => {
    expect(getStopwatchSecondHandAngleDeg(60_000)).toBe(0);
  });

  it("continues the same 60-second cycle past a minute (75 sec reads the same as 15 sec)", () => {
    expect(getStopwatchSecondHandAngleDeg(75_000)).toBeCloseTo(90);
  });

  it("keeps cycling correctly across multiple minutes", () => {
    // 3 minutes 30 seconds — well past one full revolution.
    expect(getStopwatchSecondHandAngleDeg(3 * 60_000 + 30_000)).toBeCloseTo(180);
  });

  it("keeps cycling correctly past 60 minutes", () => {
    // 1 hour, 0 minutes, 15 seconds.
    expect(getStopwatchSecondHandAngleDeg(60 * 60_000 + 15_000)).toBeCloseTo(90);
  });

  it("treats a negative elapsed value as 0 rather than producing nonsensical geometry", () => {
    expect(getStopwatchSecondHandAngleDeg(-5_000)).toBe(0);
  });

  it("normalizes non-finite input to 0° rather than propagating NaN", () => {
    expect(getStopwatchSecondHandAngleDeg(NaN)).toBe(0);
    expect(getStopwatchSecondHandAngleDeg(Infinity)).toBe(0);
  });
});

describe("getStopwatchMinuteSubdialAngleDeg", () => {
  it("starts at 0°", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(0)).toBe(0);
  });

  it("reaches 90°/180°/270° at 7.5/15/22.5 minutes", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(7.5 * 60_000)).toBeCloseTo(90);
    expect(getStopwatchMinuteSubdialAngleDeg(15 * 60_000)).toBeCloseTo(180);
    expect(getStopwatchMinuteSubdialAngleDeg(22.5 * 60_000)).toBeCloseTo(270);
  });

  it("is just below 360° at 29:59.999", () => {
    const angle = getStopwatchMinuteSubdialAngleDeg(29 * 60_000 + 59_999);
    expect(angle).toBeLessThan(360);
    expect(angle).toBeGreaterThan(359.9);
  });

  it("wraps to exactly 0° at 30 minutes, not 360°", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(30 * 60_000)).toBe(0);
  });

  it("reaches 180° again at 45 minutes (halfway through the second 30-minute cycle)", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(45 * 60_000)).toBeCloseTo(180);
  });

  it("wraps to exactly 0° again at 60 minutes", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(60 * 60_000)).toBe(0);
  });

  it("keeps cycling correctly well past 60 minutes", () => {
    // 2 hours, 7.5 minutes.
    expect(getStopwatchMinuteSubdialAngleDeg(2 * 60 * 60_000 + 7.5 * 60_000)).toBeCloseTo(90);
  });

  it("progresses continuously rather than jumping once per minute", () => {
    // Halfway between the 0-minute and 1-minute mark should read roughly
    // half of one minute's worth of subdial progress, not 0 (a once-per-
    // minute jump) or the full one-minute value.
    const halfMinuteAngle = getStopwatchMinuteSubdialAngleDeg(30_000);
    const oneMinuteAngle = getStopwatchMinuteSubdialAngleDeg(60_000);
    expect(halfMinuteAngle).toBeGreaterThan(0);
    expect(halfMinuteAngle).toBeLessThan(oneMinuteAngle);
  });

  it("treats a negative elapsed value as 0 rather than producing nonsensical geometry", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(-5_000)).toBe(0);
  });

  it("normalizes non-finite input to 0° rather than propagating NaN", () => {
    expect(getStopwatchMinuteSubdialAngleDeg(NaN)).toBe(0);
  });
});
