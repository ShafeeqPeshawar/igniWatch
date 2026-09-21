import { describe, expect, it } from "vitest";
import { getClockHandAngles } from "./clock-hands";

describe("getClockHandAngles", () => {
  it("puts every hand at 0° at 12:00:00", () => {
    const angles = getClockHandAngles({ hour: 12, minute: 0, second: 0 });
    expect(angles.hourDeg).toBe(0);
    expect(angles.minuteDeg).toBe(0);
    expect(angles.secondDeg).toBe(0);
  });

  it("puts the hour hand at 90° at 03:00:00", () => {
    const angles = getClockHandAngles({ hour: 3, minute: 0, second: 0 });
    expect(angles.hourDeg).toBeCloseTo(90);
  });

  it("puts the hour hand halfway to 4 and the minute hand at 6 at 03:30:00", () => {
    const angles = getClockHandAngles({ hour: 3, minute: 30, second: 0 });
    expect(angles.hourDeg).toBeCloseTo(105);
    expect(angles.minuteDeg).toBeCloseTo(180);
  });

  it("matches the documented 06:45:00 checkpoint", () => {
    const angles = getClockHandAngles({ hour: 6, minute: 45, second: 0 });
    expect(angles.hourDeg).toBeCloseTo(202.5);
    expect(angles.minuteDeg).toBeCloseTo(270);
  });

  it("reads correctly just before rolling over at 23:59:59", () => {
    const angles = getClockHandAngles({ hour: 23, minute: 59, second: 59 });
    expect(angles.hourDeg).toBeGreaterThan(359);
    expect(angles.hourDeg).toBeLessThan(360);
    expect(angles.minuteDeg).toBeGreaterThan(359);
    expect(angles.minuteDeg).toBeLessThan(360);
    expect(angles.secondDeg).toBeGreaterThan(353);
    expect(angles.secondDeg).toBeLessThan(360);
  });

  it("reduces a 24-hour value onto the 12-hour dial via wrapping, not a separate % 12 step", () => {
    const afternoon = getClockHandAngles({ hour: 15, minute: 0, second: 0 }); // 3 PM
    const morning = getClockHandAngles({ hour: 3, minute: 0, second: 0 }); // 3 AM
    expect(afternoon.hourDeg).toBeCloseTo(morning.hourDeg);
  });

  it("lets seconds visibly move both the minute hand and the hour hand (continuous progression, not once-per-unit jumps)", () => {
    // 03:15:30 — 30 seconds past the exact 15-minute mark.
    const angles = getClockHandAngles({ hour: 3, minute: 15, second: 30 });
    const exactQuarterPast = getClockHandAngles({ hour: 3, minute: 15, second: 0 });
    expect(angles.minuteDeg).toBeGreaterThan(exactQuarterPast.minuteDeg);
    expect(angles.hourDeg).toBeGreaterThan(exactQuarterPast.hourDeg);
  });

  it("supports a fractional second for continuous sub-second precision, with no rounding applied", () => {
    const wholeSecond = getClockHandAngles({ hour: 0, minute: 0, second: 30 });
    const halfPastSecond = getClockHandAngles({ hour: 0, minute: 0, second: 30.5 });
    expect(halfPastSecond.secondDeg).toBeGreaterThan(wholeSecond.secondDeg);
  });

  it("wraps an out-of-range component (minute = 75) correctly instead of producing an invalid angle", () => {
    const overflowed = getClockHandAngles({ hour: 1, minute: 75, second: 0 }); // 1:75 == 2:15
    const equivalent = getClockHandAngles({ hour: 2, minute: 15, second: 0 });
    expect(overflowed.hourDeg).toBeCloseTo(equivalent.hourDeg);
    expect(overflowed.minuteDeg).toBeCloseTo(equivalent.minuteDeg);
  });

  it("normalizes a non-finite component to 0 rather than propagating NaN", () => {
    const angles = getClockHandAngles({ hour: NaN, minute: 0, second: 0 });
    expect(angles.hourDeg).toBe(0);
    expect(Number.isNaN(angles.minuteDeg)).toBe(false);
    expect(Number.isNaN(angles.secondDeg)).toBe(false);
  });

  // Additive worked examples (Phase 6D2) — the structural properties above
  // already prove the underlying math is correct; these are exact,
  // named readings that double as readable specification for the values
  // Phase 6D3's analog World Clock will actually feed this function.
  it("matches the exact 06:30:00 checkpoint", () => {
    const angles = getClockHandAngles({ hour: 6, minute: 30, second: 0 });
    expect(angles.hourDeg).toBeCloseTo(195);
    expect(angles.minuteDeg).toBeCloseTo(180);
    expect(angles.secondDeg).toBe(0);
  });

  it("matches the exact 10:20:30 checkpoint", () => {
    const angles = getClockHandAngles({ hour: 10, minute: 20, second: 30 });
    expect(angles.hourDeg).toBeCloseTo(310.25);
    expect(angles.minuteDeg).toBeCloseTo(123);
    expect(angles.secondDeg).toBeCloseTo(180);
  });

  it("matches the exact 10:20:30.500 checkpoint — the fractional .5s moves all three hands together", () => {
    const whole = getClockHandAngles({ hour: 10, minute: 20, second: 30 });
    const fractional = getClockHandAngles({ hour: 10, minute: 20, second: 30.5 });
    // Second hand reflects the .500 directly: half of one second's sweep (6°) further than the whole-second reading.
    expect(fractional.secondDeg).toBeCloseTo(whole.secondDeg + 3);
    // Minute hand reflects the same 0.5s as a tiny fraction of a minute's sweep.
    expect(fractional.minuteDeg).toBeGreaterThan(whole.minuteDeg);
    expect(fractional.minuteDeg).toBeCloseTo(123.05);
    // Hour hand reflects it too, as a tinier fraction still — continuous elapsed time, not a stepped value.
    expect(fractional.hourDeg).toBeGreaterThan(whole.hourDeg);
    expect(fractional.hourDeg).toBeCloseTo(310.2541666666666, 5);
  });
});
