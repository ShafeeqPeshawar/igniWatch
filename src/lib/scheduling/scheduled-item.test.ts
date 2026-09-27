import { describe, expect, it } from "vitest";
import {
  REMINDER_DEFAULT_RING_DURATION,
  REMINDER_DEFAULT_SOUND_ID,
  WEEKDAY_ORDER,
  acknowledgeOccurrence,
  isValidCalendarDate,
  isValidHour,
  isValidMinute,
  isValidRecurrenceRule,
  isValidScheduledItemDefinition,
  isWeekday,
  normalizeLabel,
  normalizeWeekdays,
  recurrenceRulesEqual,
  setEnabled,
  type RecurrenceRule,
  type ScheduledItemDefinition,
} from "./scheduled-item";

const baseAlarm: ScheduledItemDefinition = {
  id: "alarm-1",
  kind: "alarm",
  label: "",
  recurrence: { type: "daily", hour: 7, minute: 30 },
  enabled: true,
  notify: false,
  createdAt: Date.UTC(2000, 0, 1),
  scheduleEffectiveFrom: null,
  lastHandledOccurrenceKey: null,
};

describe("normalizeLabel", () => {
  it("an Alarm without a label is valid — normalizes to an empty string", () => {
    expect(normalizeLabel("alarm", "")).toEqual({ ok: true, label: "" });
  });

  it("an Alarm with a whitespace-only label normalizes to an empty string, still valid", () => {
    expect(normalizeLabel("alarm", "   ")).toEqual({ ok: true, label: "" });
  });

  it("a Reminder with a missing/empty label is invalid", () => {
    expect(normalizeLabel("reminder", "")).toEqual({ ok: false });
  });

  it("a Reminder with a whitespace-only label is invalid", () => {
    expect(normalizeLabel("reminder", "   \t  ")).toEqual({ ok: false });
  });

  it("a Reminder with real text is valid and trimmed", () => {
    expect(normalizeLabel("reminder", "  Join the meeting  ")).toEqual({ ok: true, label: "Join the meeting" });
  });

  it("an Alarm with real text is valid and trimmed", () => {
    expect(normalizeLabel("alarm", "  Wake up  ")).toEqual({ ok: true, label: "Wake up" });
  });
});

describe("hour/minute validation", () => {
  it("accepts valid hours 0-23", () => {
    expect(isValidHour(0)).toBe(true);
    expect(isValidHour(23)).toBe(true);
    expect(isValidHour(12)).toBe(true);
  });

  it("rejects invalid hours", () => {
    expect(isValidHour(-1)).toBe(false);
    expect(isValidHour(24)).toBe(false);
    expect(isValidHour(7.5)).toBe(false);
    expect(isValidHour(NaN)).toBe(false);
  });

  it("accepts valid minutes 0-59", () => {
    expect(isValidMinute(0)).toBe(true);
    expect(isValidMinute(59)).toBe(true);
  });

  it("rejects invalid minutes", () => {
    expect(isValidMinute(-1)).toBe(false);
    expect(isValidMinute(60)).toBe(false);
    expect(isValidMinute(30.5)).toBe(false);
  });
});

describe("isValidCalendarDate", () => {
  it("accepts ordinary valid dates", () => {
    expect(isValidCalendarDate(2026, 9, 23)).toBe(true);
    expect(isValidCalendarDate(2026, 1, 31)).toBe(true);
  });

  it("rejects February 31 rather than silently rolling it into March", () => {
    expect(isValidCalendarDate(2026, 2, 31)).toBe(false);
  });

  it("accepts February 29 only in a leap year", () => {
    expect(isValidCalendarDate(2024, 2, 29)).toBe(true);
    expect(isValidCalendarDate(2026, 2, 29)).toBe(false);
  });

  it("rejects month/day out of range", () => {
    expect(isValidCalendarDate(2026, 0, 15)).toBe(false);
    expect(isValidCalendarDate(2026, 13, 15)).toBe(false);
    expect(isValidCalendarDate(2026, 4, 31)).toBe(false); // April has 30 days
    expect(isValidCalendarDate(2026, 4, 0)).toBe(false);
  });
});

describe("weekday helpers", () => {
  it("isWeekday accepts only the seven canonical values", () => {
    expect(isWeekday("mon")).toBe(true);
    expect(isWeekday("sun")).toBe(true);
    expect(isWeekday("monday")).toBe(false);
    expect(isWeekday(1)).toBe(false);
    expect(isWeekday(null)).toBe(false);
  });

  it("normalizeWeekdays de-duplicates and sorts into canonical Monday-first order", () => {
    expect(normalizeWeekdays(["fri", "mon", "wed"])).toEqual(["mon", "wed", "fri"]);
  });

  it("normalizeWeekdays de-duplicates repeated entries deterministically", () => {
    expect(normalizeWeekdays(["fri", "mon", "fri", "mon"])).toEqual(["mon", "fri"]);
  });

  it("WEEKDAY_ORDER is the documented Monday-first order", () => {
    expect(WEEKDAY_ORDER).toEqual(["mon", "tue", "wed", "thu", "fri", "sat", "sun"]);
  });
});

describe("recurrenceRulesEqual", () => {
  it("different types are never equal", () => {
    expect(recurrenceRulesEqual({ type: "daily", hour: 7, minute: 0 }, { type: "weekly", days: ["mon"], hour: 7, minute: 0 })).toBe(false);
  });

  it("once rules compare date and time", () => {
    const a: RecurrenceRule = { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 };
    const sameDate: RecurrenceRule = { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 };
    const differentDate: RecurrenceRule = { type: "once", date: { year: 2026, month: 6, day: 16 }, hour: 7, minute: 0 };
    expect(recurrenceRulesEqual(a, sameDate)).toBe(true);
    expect(recurrenceRulesEqual(a, differentDate)).toBe(false);
  });

  it("daily rules compare hour/minute", () => {
    expect(recurrenceRulesEqual({ type: "daily", hour: 7, minute: 0 }, { type: "daily", hour: 7, minute: 0 })).toBe(true);
    expect(recurrenceRulesEqual({ type: "daily", hour: 7, minute: 0 }, { type: "daily", hour: 9, minute: 0 })).toBe(false);
  });

  it("weekly rules compare days regardless of input order (via normalizeWeekdays)", () => {
    const a: RecurrenceRule = { type: "weekly", days: ["mon", "wed", "fri"], hour: 8, minute: 0 };
    const reordered: RecurrenceRule = { type: "weekly", days: ["fri", "mon", "wed"], hour: 8, minute: 0 };
    const differentDays: RecurrenceRule = { type: "weekly", days: ["tue"], hour: 8, minute: 0 };
    expect(recurrenceRulesEqual(a, reordered)).toBe(true);
    expect(recurrenceRulesEqual(a, differentDays)).toBe(false);
  });

  it("relative rules compare targetInstant", () => {
    const instant = Date.UTC(2026, 8, 23, 12, 0);
    expect(recurrenceRulesEqual({ type: "relative", targetInstant: instant }, { type: "relative", targetInstant: instant })).toBe(true);
    expect(recurrenceRulesEqual({ type: "relative", targetInstant: instant }, { type: "relative", targetInstant: instant + 1 })).toBe(false);
  });
});

describe("isValidRecurrenceRule", () => {
  it("accepts a valid once rule", () => {
    const rule: RecurrenceRule = { type: "once", date: { year: 2026, month: 9, day: 24 }, hour: 14, minute: 0 };
    expect(isValidRecurrenceRule(rule)).toBe(true);
  });

  it("rejects a once rule with an invalid calendar date", () => {
    const rule: RecurrenceRule = { type: "once", date: { year: 2026, month: 2, day: 31 }, hour: 14, minute: 0 };
    expect(isValidRecurrenceRule(rule)).toBe(false);
  });

  it("accepts a valid daily rule", () => {
    expect(isValidRecurrenceRule({ type: "daily", hour: 7, minute: 30 })).toBe(true);
  });

  it("rejects a daily rule with an invalid hour", () => {
    expect(isValidRecurrenceRule({ type: "daily", hour: 24, minute: 0 })).toBe(false);
  });

  it("accepts a valid weekly rule with selected days", () => {
    expect(isValidRecurrenceRule({ type: "weekly", days: ["mon", "wed", "fri"], hour: 8, minute: 0 })).toBe(true);
  });

  it("rejects a weekly rule with an empty day set", () => {
    expect(isValidRecurrenceRule({ type: "weekly", days: [], hour: 8, minute: 0 })).toBe(false);
  });

  it("accepts a valid relative rule", () => {
    expect(isValidRecurrenceRule({ type: "relative", targetInstant: Date.UTC(2026, 8, 23, 12, 0) })).toBe(true);
  });

  it("rejects a relative rule with a non-finite target instant", () => {
    expect(isValidRecurrenceRule({ type: "relative", targetInstant: NaN })).toBe(false);
  });
});

describe("isValidScheduledItemDefinition", () => {
  it("a valid Alarm with an empty label is valid", () => {
    expect(isValidScheduledItemDefinition(baseAlarm)).toBe(true);
  });

  it("a Reminder with an empty label is invalid", () => {
    const reminder: ScheduledItemDefinition = { ...baseAlarm, kind: "reminder", label: "" };
    expect(isValidScheduledItemDefinition(reminder)).toBe(false);
  });

  it("an otherwise-valid item with an invalid recurrence rule is invalid", () => {
    const invalid: ScheduledItemDefinition = { ...baseAlarm, recurrence: { type: "daily", hour: 99, minute: 0 } };
    expect(isValidScheduledItemDefinition(invalid)).toBe(false);
  });

  it("a non-finite createdAt is invalid", () => {
    const invalid: ScheduledItemDefinition = { ...baseAlarm, createdAt: NaN };
    expect(isValidScheduledItemDefinition(invalid)).toBe(false);
  });

  it("a null scheduleEffectiveFrom is valid (the ordinary never-edited case)", () => {
    expect(isValidScheduledItemDefinition({ ...baseAlarm, scheduleEffectiveFrom: null })).toBe(true);
  });

  it("a finite scheduleEffectiveFrom is valid", () => {
    expect(isValidScheduledItemDefinition({ ...baseAlarm, scheduleEffectiveFrom: Date.UTC(2026, 5, 15) })).toBe(true);
  });

  it("a non-finite (non-null) scheduleEffectiveFrom is invalid", () => {
    expect(isValidScheduledItemDefinition({ ...baseAlarm, scheduleEffectiveFrom: NaN })).toBe(false);
  });
});

describe("setEnabled", () => {
  it("changes only enabled", () => {
    const handled = { ...baseAlarm, lastHandledOccurrenceKey: "alarm-1:1000" };
    const next = setEnabled(handled, false);
    expect(next.enabled).toBe(false);
    expect(next.lastHandledOccurrenceKey).toBe("alarm-1:1000");
    expect(next.label).toBe(handled.label);
  });

  it("re-enabling preserves lastHandledOccurrenceKey rather than resetting it", () => {
    const handled = { ...baseAlarm, enabled: false, lastHandledOccurrenceKey: "alarm-1:2000" };
    const next = setEnabled(handled, true);
    expect(next.enabled).toBe(true);
    expect(next.lastHandledOccurrenceKey).toBe("alarm-1:2000");
  });

  it("never changes createdAt in either direction — it is not lastEnabledAt", () => {
    const disabled = setEnabled(baseAlarm, false);
    expect(disabled.createdAt).toBe(baseAlarm.createdAt);
    const reenabled = setEnabled(disabled, true);
    expect(reenabled.createdAt).toBe(baseAlarm.createdAt);
  });
});

describe("acknowledgeOccurrence", () => {
  it("records the given occurrence key", () => {
    const next = acknowledgeOccurrence(baseAlarm, "alarm-1:1234");
    expect(next.lastHandledOccurrenceKey).toBe("alarm-1:1234");
  });

  it("leaves every other field untouched", () => {
    const next = acknowledgeOccurrence(baseAlarm, "alarm-1:1234");
    expect(next.id).toBe(baseAlarm.id);
    expect(next.kind).toBe(baseAlarm.kind);
    expect(next.label).toBe(baseAlarm.label);
    expect(next.recurrence).toBe(baseAlarm.recurrence);
    expect(next.enabled).toBe(baseAlarm.enabled);
    expect(next.notify).toBe(baseAlarm.notify);
    expect(next.createdAt).toBe(baseAlarm.createdAt);
  });
});

describe("Reminder creation defaults (Phase 7E.2)", () => {
  it("REMINDER_DEFAULT_SOUND_ID is the existing canonical Sound Off value", () => {
    expect(REMINDER_DEFAULT_SOUND_ID).toBe("none");
  });

  it("REMINDER_DEFAULT_RING_DURATION is the existing canonical once-only value", () => {
    expect(REMINDER_DEFAULT_RING_DURATION).toBe("once");
  });
});
