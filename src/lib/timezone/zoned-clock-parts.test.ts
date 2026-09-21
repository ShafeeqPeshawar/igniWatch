import { describe, expect, it } from "vitest";
import { getZonedClockParts } from "./zoned-clock-parts";

// Comfortably clear of any DST transition anywhere tested in this file —
// same reference dates timezone-format.test.ts already uses (2026-01-15
// for winter/baseline, 2026-07-15 for summer), so results are directly
// cross-checkable against that file's own already-verified offsets.
const WINTER = Date.UTC(2026, 0, 15, 12, 30, 45);
const SUMMER = Date.UTC(2026, 6, 15, 12, 30, 45);

describe("getZonedClockParts", () => {
  it("returns the UTC baseline unchanged", () => {
    expect(getZonedClockParts(WINTER, "UTC")).toEqual({ hour: 12, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves Europe/London in winter (GMT, UTC+0)", () => {
    expect(getZonedClockParts(WINTER, "Europe/London")).toEqual({ hour: 12, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves Europe/London in summer (BST, UTC+1)", () => {
    expect(getZonedClockParts(SUMMER, "Europe/London")).toEqual({ hour: 13, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves America/New_York in winter (EST, UTC-5)", () => {
    expect(getZonedClockParts(WINTER, "America/New_York")).toEqual({ hour: 7, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves America/New_York in summer (EDT, UTC-4)", () => {
    expect(getZonedClockParts(SUMMER, "America/New_York")).toEqual({ hour: 8, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves Asia/Dubai (UTC+4, no DST)", () => {
    expect(getZonedClockParts(WINTER, "Asia/Dubai")).toEqual({ hour: 16, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves Asia/Karachi (UTC+5, no DST)", () => {
    expect(getZonedClockParts(WINTER, "Asia/Karachi")).toEqual({ hour: 17, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves Asia/Kolkata's fractional UTC+5:30 offset correctly (not assumed whole-hour)", () => {
    // 12:30:45 UTC + 5:30 = 18:00:45 — the 30-minute offset carries the
    // minutes into the next hour, which is exactly what a whole-hour
    // assumption would get wrong.
    expect(getZonedClockParts(WINTER, "Asia/Kolkata")).toEqual({ hour: 18, minute: 0, second: 45, millisecond: 0 });
  });

  it("resolves Asia/Kathmandu's fractional UTC+5:45 offset correctly", () => {
    expect(getZonedClockParts(WINTER, "Asia/Kathmandu")).toEqual({ hour: 18, minute: 15, second: 45, millisecond: 0 });
  });

  it("resolves Australia/Sydney in its summer (AEDT, UTC+11) using the January instant", () => {
    // Sydney's DST calendar is the opposite of the northern-hemisphere
    // zones above — January is Sydney's summer, not its winter.
    expect(getZonedClockParts(WINTER, "Australia/Sydney")).toEqual({ hour: 23, minute: 30, second: 45, millisecond: 0 });
  });

  it("resolves Australia/Sydney in its winter (AEST, UTC+10) using the July instant", () => {
    expect(getZonedClockParts(SUMMER, "Australia/Sydney")).toEqual({ hour: 22, minute: 30, second: 45, millisecond: 0 });
  });

  describe("Europe/London DST transitions", () => {
    it("spring-forward (2026-03-29): civil time jumps forward, 00:59:59 -> 02:00:00", () => {
      const before = Date.UTC(2026, 2, 29, 0, 59, 59);
      const after = Date.UTC(2026, 2, 29, 1, 0, 0);
      expect(getZonedClockParts(before, "Europe/London")).toEqual({ hour: 0, minute: 59, second: 59, millisecond: 0 });
      expect(getZonedClockParts(after, "Europe/London")).toEqual({ hour: 2, minute: 0, second: 0, millisecond: 0 });
    });

    it("fall-back (2026-10-25): civil time moves backward, 01:59:59 -> 01:00:00", () => {
      const before = Date.UTC(2026, 9, 25, 0, 59, 59);
      const after = Date.UTC(2026, 9, 25, 1, 0, 0);
      expect(getZonedClockParts(before, "Europe/London")).toEqual({ hour: 1, minute: 59, second: 59, millisecond: 0 });
      expect(getZonedClockParts(after, "Europe/London")).toEqual({ hour: 1, minute: 0, second: 0, millisecond: 0 });
    });
  });

  describe("America/New_York DST transitions", () => {
    it("spring-forward (2026-03-08): civil time jumps forward, 01:59:59 -> 03:00:00", () => {
      const before = Date.UTC(2026, 2, 8, 6, 59, 59);
      const after = Date.UTC(2026, 2, 8, 7, 0, 0);
      expect(getZonedClockParts(before, "America/New_York")).toEqual({ hour: 1, minute: 59, second: 59, millisecond: 0 });
      expect(getZonedClockParts(after, "America/New_York")).toEqual({ hour: 3, minute: 0, second: 0, millisecond: 0 });
    });

    it("fall-back (2026-11-01): civil time moves backward, 01:59:59 -> 01:00:00", () => {
      const before = Date.UTC(2026, 10, 1, 5, 59, 59);
      const after = Date.UTC(2026, 10, 1, 6, 0, 0);
      expect(getZonedClockParts(before, "America/New_York")).toEqual({ hour: 1, minute: 59, second: 59, millisecond: 0 });
      expect(getZonedClockParts(after, "America/New_York")).toEqual({ hour: 1, minute: 0, second: 0, millisecond: 0 });
    });
  });

  it("represents midnight as hour 0, never 24", () => {
    const midnight = Date.UTC(2026, 5, 15, 0, 0, 0);
    expect(getZonedClockParts(midnight, "UTC")).toEqual({ hour: 0, minute: 0, second: 0, millisecond: 0 });
  });

  it("represents noon as hour 12", () => {
    const noon = Date.UTC(2026, 5, 15, 12, 0, 0);
    expect(getZonedClockParts(noon, "UTC")).toEqual({ hour: 12, minute: 0, second: 0, millisecond: 0 });
  });

  it("extracts a non-zero millisecond component directly from the instant, independent of the zoned second", () => {
    const withMillis = Date.UTC(2026, 5, 15, 10, 20, 30, 500);
    expect(getZonedClockParts(withMillis, "UTC")).toEqual({ hour: 10, minute: 20, second: 30, millisecond: 500 });
  });

  it("throws for a genuinely invalid IANA timezone, matching every other timezone-layer function's convention", () => {
    expect(() => getZonedClockParts(WINTER, "Not/AZone")).toThrow(RangeError);
  });

  it("throws for a non-finite instant, the same way Intl itself does for an Invalid Date", () => {
    expect(() => getZonedClockParts(NaN, "UTC")).toThrow(RangeError);
  });
});
