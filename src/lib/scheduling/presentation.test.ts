import { describe, expect, it } from "vitest";
import { formatAlarmDisplayTime, formatNextOccurrenceDayLabel, formatNextOccurrenceLabel, formatRecurrenceSummary } from "./presentation";
import type { RecurrenceRule, ScheduledItemDefinition } from "./scheduled-item";

const TIME_ZONE = "Europe/London";

function makeAlarm(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
  return {
    id: "a1",
    kind: "alarm",
    label: "",
    recurrence: { type: "daily", hour: 18, minute: 30 },
    enabled: true,
    notify: false,
    createdAt: Date.UTC(2026, 5, 1, 0, 0, 0),
    scheduleEffectiveFrom: null,
    lastHandledOccurrenceKey: null,
    ...overrides,
  };
}

describe("formatNextOccurrenceDayLabel", () => {
  it("labels today as Today", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const occurrence = Date.UTC(2026, 5, 15, 17, 15, 0);
    expect(formatNextOccurrenceDayLabel(occurrence, now, TIME_ZONE)).toBe("Today");
  });

  it("labels the next calendar day as Tomorrow", () => {
    const now = Date.UTC(2026, 5, 15, 20, 0, 0);
    const occurrence = Date.UTC(2026, 5, 16, 6, 30, 0);
    expect(formatNextOccurrenceDayLabel(occurrence, now, TIME_ZONE)).toBe("Tomorrow");
  });

  it("labels 2-6 days ahead with the weekday name alone", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const occurrence = Date.UTC(2026, 5, 18, 8, 0, 0);
    expect(formatNextOccurrenceDayLabel(occurrence, now, TIME_ZONE)).toBe("Thursday");
  });
});

describe("formatNextOccurrenceLabel", () => {
  it("labels an occurrence later the same day as Today", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0); // 09:00 BST
    const occurrence = Date.UTC(2026, 5, 15, 17, 15, 0); // 18:15 BST
    expect(formatNextOccurrenceLabel(occurrence, now, TIME_ZONE, "24")).toBe("Today · 18:15");
  });

  it("labels an occurrence on the following calendar day as Tomorrow", () => {
    const now = Date.UTC(2026, 5, 15, 20, 0, 0); // 21:00 BST, June 15
    const tomorrowOccurrence = Date.UTC(2026, 5, 16, 6, 30, 0); // 07:30 BST, June 16
    expect(formatNextOccurrenceLabel(tomorrowOccurrence, now, TIME_ZONE, "24")).toBe("Tomorrow · 07:30");
  });

  it("labels an occurrence 2-6 days ahead with the weekday name", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0); // Monday, June 15
    const occurrence = Date.UTC(2026, 5, 18, 8, 0, 0); // Thursday, June 18 — 3 days ahead
    expect(formatNextOccurrenceLabel(occurrence, now, TIME_ZONE, "24")).toBe("Thursday · 09:00");
  });

  it("labels an occurrence a week or more ahead with a short date", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const occurrence = Date.UTC(2026, 8, 23, 8, 0, 0); // months later
    expect(formatNextOccurrenceLabel(occurrence, now, TIME_ZONE, "24")).toBe("Sep 23 · 09:00");
  });

  it("respects the 12-hour format preference", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const occurrence = Date.UTC(2026, 5, 15, 17, 15, 0);
    expect(formatNextOccurrenceLabel(occurrence, now, TIME_ZONE, "12")).toBe("Today · 6:15 PM");
  });
});

describe("formatRecurrenceSummary", () => {
  it("once", () => {
    const rule: RecurrenceRule = { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 };
    expect(formatRecurrenceSummary(rule)).toBe("Once");
  });

  it("daily", () => {
    expect(formatRecurrenceSummary({ type: "daily", hour: 7, minute: 0 })).toBe("Daily");
  });

  it("weekly with all seven days reads as Daily", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], hour: 7, minute: 0 };
    expect(formatRecurrenceSummary(rule)).toBe("Daily");
  });

  it("weekly with Mon-Fri reads as Weekdays", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], hour: 7, minute: 0 };
    expect(formatRecurrenceSummary(rule)).toBe("Weekdays");
  });

  it("weekly with Mon-Fri in any input order still reads as Weekdays", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["fri", "wed", "mon", "tue", "thu"], hour: 7, minute: 0 };
    expect(formatRecurrenceSummary(rule)).toBe("Weekdays");
  });

  it("weekly with a single day shows the full weekday name", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["wed"], hour: 7, minute: 0 };
    expect(formatRecurrenceSummary(rule)).toBe("Wednesday");
  });

  it("weekly with a custom subset shows short comma-separated labels in canonical order", () => {
    const rule: RecurrenceRule = { type: "weekly", days: ["fri", "mon"], hour: 7, minute: 0 };
    expect(formatRecurrenceSummary(rule)).toBe("Mon, Fri");
  });

  it("relative", () => {
    const rule: RecurrenceRule = { type: "relative", targetInstant: Date.UTC(2026, 8, 23, 12, 0) };
    expect(formatRecurrenceSummary(rule)).toBe("One-time");
  });
});

describe("formatAlarmDisplayTime", () => {
  it("shows the actual next-occurrence time for an enabled alarm", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0); // 09:00 BST — before today's 18:30
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "daily", hour: 18, minute: 30 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "24")).toBe("18:30");
  });

  it("respects the 12-hour format for an enabled alarm", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "daily", hour: 18, minute: 30 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "12")).toBe("6:30 PM");
  });

  it("shows the bare recurrence time (24h) for a disabled alarm, with no live next occurrence", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const alarm = makeAlarm({ enabled: false, recurrence: { type: "daily", hour: 7, minute: 5 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "24")).toBe("07:05");
  });

  it("shows the bare recurrence time (12h, AM) for a disabled alarm", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const alarm = makeAlarm({ enabled: false, recurrence: { type: "daily", hour: 7, minute: 5 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "12")).toBe("7:05 AM");
  });

  it("shows the bare recurrence time (12h, PM, noon boundary) for a disabled alarm", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const alarm = makeAlarm({ enabled: false, recurrence: { type: "daily", hour: 12, minute: 0 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "12")).toBe("12:00 PM");
  });
});
