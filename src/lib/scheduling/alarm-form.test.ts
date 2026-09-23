import { describe, expect, it } from "vitest";
import {
  buildRecurrenceRule,
  customDaysOf,
  formatCalendarDateIso,
  parseCalendarDateIso,
  recurrenceModeOf,
} from "./alarm-form";
import type { RecurrenceRule } from "./scheduled-item";

describe("recurrenceModeOf", () => {
  it("reads a once rule as once", () => {
    const rule: RecurrenceRule = { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 };
    expect(recurrenceModeOf(rule)).toBe("once");
  });

  it("reads a daily rule as daily", () => {
    expect(recurrenceModeOf({ type: "daily", hour: 7, minute: 0 })).toBe("daily");
  });

  it("reads a weekly rule with exactly Mon-Fri as weekdays", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], hour: 7, minute: 0 };
    expect(recurrenceModeOf(rule)).toBe("weekdays");
  });

  it("reads a weekly rule with Mon-Fri in any order as weekdays", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["fri", "wed", "mon", "tue", "thu"], hour: 7, minute: 0 };
    expect(recurrenceModeOf(rule)).toBe("weekdays");
  });

  it("reads a weekly rule with all seven days as custom", () => {
    const rule: RecurrenceRule = {
      type: "weekly",
      days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"],
      hour: 7,
      minute: 0,
    };
    expect(recurrenceModeOf(rule)).toBe("custom");
  });

  it("reads a weekly rule with a different subset as custom", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["sat", "sun"], hour: 7, minute: 0 };
    expect(recurrenceModeOf(rule)).toBe("custom");
  });

  it("reads a relative rule defensively as custom", () => {
    expect(recurrenceModeOf({ type: "relative", targetInstant: Date.UTC(2026, 5, 15) })).toBe("custom");
  });
});

describe("customDaysOf", () => {
  it("returns the weekly rule's days", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["mon", "wed"], hour: 7, minute: 0 };
    expect(customDaysOf(rule)).toEqual(["mon", "wed"]);
  });

  it("returns an empty array for a non-weekly rule", () => {
    expect(customDaysOf({ type: "daily", hour: 7, minute: 0 })).toEqual([]);
  });
});

describe("buildRecurrenceRule", () => {
  it("returns null when the hour is missing", () => {
    expect(buildRecurrenceRule({ mode: "daily", hour: null, minute: 0, onceDate: null, customDays: [] })).toBeNull();
  });

  it("returns null when the minute is missing", () => {
    expect(buildRecurrenceRule({ mode: "daily", hour: 7, minute: null, onceDate: null, customDays: [] })).toBeNull();
  });

  it("builds a daily rule", () => {
    expect(buildRecurrenceRule({ mode: "daily", hour: 7, minute: 30, onceDate: null, customDays: [] })).toEqual({
      type: "daily",
      hour: 7,
      minute: 30,
    });
  });

  it("builds a weekdays rule as Mon-Fri", () => {
    expect(buildRecurrenceRule({ mode: "weekdays", hour: 9, minute: 0, onceDate: null, customDays: [] })).toEqual({
      type: "weekly",
      days: ["mon", "tue", "wed", "thu", "fri"],
      hour: 9,
      minute: 0,
    });
  });

  it("builds a once rule when a date is present", () => {
    const onceDate = { year: 2026, month: 7, day: 4 };
    expect(buildRecurrenceRule({ mode: "once", hour: 8, minute: 15, onceDate, customDays: [] })).toEqual({
      type: "once",
      date: onceDate,
      hour: 8,
      minute: 15,
    });
  });

  it("returns null for once mode with no date", () => {
    expect(buildRecurrenceRule({ mode: "once", hour: 8, minute: 15, onceDate: null, customDays: [] })).toBeNull();
  });

  it("builds a custom rule from the selected days", () => {
    expect(
      buildRecurrenceRule({ mode: "custom", hour: 6, minute: 45, onceDate: null, customDays: ["sat", "sun"] }),
    ).toEqual({ type: "weekly", days: ["sat", "sun"], hour: 6, minute: 45 });
  });

  it("returns null for custom mode with no day selected", () => {
    expect(buildRecurrenceRule({ mode: "custom", hour: 6, minute: 45, onceDate: null, customDays: [] })).toBeNull();
  });
});

describe("formatCalendarDateIso / parseCalendarDateIso", () => {
  it("formats a calendar date as a zero-padded ISO string", () => {
    expect(formatCalendarDateIso({ year: 2026, month: 6, day: 5 })).toBe("2026-06-05");
  });

  it("round-trips through parseCalendarDateIso", () => {
    const date = { year: 2026, month: 12, day: 31 };
    expect(parseCalendarDateIso(formatCalendarDateIso(date))).toEqual(date);
  });

  it("returns null for a malformed string", () => {
    expect(parseCalendarDateIso("not-a-date")).toBeNull();
  });

  it("returns null for an empty string", () => {
    expect(parseCalendarDateIso("")).toBeNull();
  });
});
