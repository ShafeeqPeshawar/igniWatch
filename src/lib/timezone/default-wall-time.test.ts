import { describe, expect, it } from "vitest";
import { addCalendarDays, calendarDateInZone, defaultWallTime, roundUpToNextFiveMinutes } from "./default-wall-time";

describe("roundUpToNextFiveMinutes", () => {
  it("keeps an already-on-boundary time unchanged", () => {
    expect(roundUpToNextFiveMinutes(10, 0)).toEqual({ hour: 10, minute: 0, rolledOverToNextDay: false });
  });

  it("rounds up, never to nearest", () => {
    expect(roundUpToNextFiveMinutes(10, 1)).toEqual({ hour: 10, minute: 5, rolledOverToNextDay: false });
    expect(roundUpToNextFiveMinutes(10, 4)).toEqual({ hour: 10, minute: 5, rolledOverToNextDay: false });
  });

  it("rounds up across an hour boundary", () => {
    expect(roundUpToNextFiveMinutes(10, 56)).toEqual({ hour: 11, minute: 0, rolledOverToNextDay: false });
  });

  it("rounds up across midnight and reports the rollover", () => {
    expect(roundUpToNextFiveMinutes(23, 58)).toEqual({ hour: 0, minute: 0, rolledOverToNextDay: true });
  });

  it("does not round backward for an exact late boundary", () => {
    expect(roundUpToNextFiveMinutes(23, 55)).toEqual({ hour: 23, minute: 55, rolledOverToNextDay: false });
  });
});

describe("calendarDateInZone", () => {
  it("reads the zone's own calendar date, not the browser/UTC date", () => {
    // 23:30 UTC on Jan 15 2026 is already Jan 16 in Auckland.
    const lateUtc = Date.UTC(2026, 0, 15, 23, 30, 0);
    expect(calendarDateInZone("Pacific/Auckland", lateUtc)).toEqual({ year: 2026, month: 1, day: 16 });
    expect(calendarDateInZone("Europe/London", lateUtc)).toEqual({ year: 2026, month: 1, day: 15 });
  });
});

describe("addCalendarDays", () => {
  it("advances within a month", () => {
    expect(addCalendarDays({ year: 2026, month: 9, day: 21 }, 1)).toEqual({ year: 2026, month: 9, day: 22 });
  });

  it("rolls over a month boundary", () => {
    expect(addCalendarDays({ year: 2026, month: 9, day: 30 }, 1)).toEqual({ year: 2026, month: 10, day: 1 });
  });

  it("rolls over a year boundary", () => {
    expect(addCalendarDays({ year: 2026, month: 12, day: 31 }, 1)).toEqual({ year: 2027, month: 1, day: 1 });
  });

  it("handles a leap-year February correctly", () => {
    expect(addCalendarDays({ year: 2028, month: 2, day: 28 }, 1)).toEqual({ year: 2028, month: 2, day: 29 });
    expect(addCalendarDays({ year: 2028, month: 2, day: 29 }, 1)).toEqual({ year: 2028, month: 3, day: 1 });
  });

  it("handles a non-leap-year February correctly", () => {
    expect(addCalendarDays({ year: 2026, month: 2, day: 28 }, 1)).toEqual({ year: 2026, month: 3, day: 1 });
  });
});

describe("defaultWallTime", () => {
  it("combines the zone's current time with round-up, unchanged date, when no rollover occurs", () => {
    // 11:56 UTC = 12:56 London (BST... no, use a fixed non-DST-ambiguous summer instant)
    const now = Date.UTC(2026, 8, 21, 11, 56, 0); // 2026-09-21T11:56:00Z -> London 12:56 BST
    expect(defaultWallTime("Europe/London", now)).toEqual({ year: 2026, month: 9, day: 21, hour: 13, minute: 0 });
  });

  it("advances the calendar date when rounding crosses midnight", () => {
    // Choose an instant whose London wall-clock reading is 23:58.
    const now = Date.UTC(2026, 8, 21, 22, 58, 0); // London BST (+60) -> 23:58
    expect(defaultWallTime("Europe/London", now)).toEqual({ year: 2026, month: 9, day: 22, hour: 0, minute: 0 });
  });
});
