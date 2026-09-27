import { describe, expect, it } from "vitest";
import {
  buildReminderRecurrenceRule,
  reminderModeLabel,
  reminderModeOf,
  resolveDurationValueForUnitChange,
  resolveRemainingDurationForEdit,
} from "./reminder-form";
import type { RecurrenceRule } from "./scheduled-item";

describe("reminderModeOf", () => {
  it("reads a 'once' rule as 'at-time'", () => {
    const rule: RecurrenceRule = { type: "once", date: { year: 2026, month: 9, day: 27 }, hour: 16, minute: 0 };
    expect(reminderModeOf(rule)).toBe("at-time");
  });

  it("reads a 'relative' rule as 'duration'", () => {
    const rule: RecurrenceRule = { type: "relative", targetInstant: Date.UTC(2026, 8, 27, 16, 30) };
    expect(reminderModeOf(rule)).toBe("duration");
  });

  it("defensively reads an unexpected 'daily'/'weekly' rule as 'at-time' — the creation UI never produces either", () => {
    expect(reminderModeOf({ type: "daily", hour: 9, minute: 0 })).toBe("at-time");
    expect(reminderModeOf({ type: "weekly", days: ["mon"], hour: 9, minute: 0 })).toBe("at-time");
  });
});

describe("reminderModeLabel", () => {
  it("labels 'at-time' as 'At a date and time'", () => {
    expect(reminderModeLabel("at-time")).toBe("At a date and time");
  });

  it("labels 'duration' as 'In a duration'", () => {
    expect(reminderModeLabel("duration")).toBe("In a duration");
  });
});

describe("buildReminderRecurrenceRule — at-time mode", () => {
  it("builds a valid 'once' rule from complete input", () => {
    const rule = buildReminderRecurrenceRule({
      mode: "at-time",
      hour: 16,
      minute: 0,
      date: { year: 2026, month: 9, day: 27 },
    });
    expect(rule).toEqual({ type: "once", date: { year: 2026, month: 9, day: 27 }, hour: 16, minute: 0 });
  });

  it("returns null when hour is missing", () => {
    expect(buildReminderRecurrenceRule({ mode: "at-time", hour: null, minute: 0, date: { year: 2026, month: 9, day: 27 } })).toBeNull();
  });

  it("returns null when minute is missing", () => {
    expect(buildReminderRecurrenceRule({ mode: "at-time", hour: 16, minute: null, date: { year: 2026, month: 9, day: 27 } })).toBeNull();
  });

  it("returns null when date is missing/unparsed", () => {
    expect(buildReminderRecurrenceRule({ mode: "at-time", hour: 16, minute: 0, date: null })).toBeNull();
  });
});

describe("buildReminderRecurrenceRule — duration mode", () => {
  const NOW = Date.UTC(2026, 8, 27, 12, 0, 0);

  it("resolves 'N minutes' to a targetInstant exactly N minutes ahead of the given now", () => {
    const rule = buildReminderRecurrenceRule({ mode: "duration", durationValue: 30, durationUnit: "minutes", nowInstant: NOW });
    expect(rule).toEqual({ type: "relative", targetInstant: NOW + 30 * 60_000 });
  });

  it("resolves 'N hours' to a targetInstant exactly N hours ahead of the given now", () => {
    const rule = buildReminderRecurrenceRule({ mode: "duration", durationValue: 2, durationUnit: "hours", nowInstant: NOW });
    expect(rule).toEqual({ type: "relative", targetInstant: NOW + 2 * 3_600_000 });
  });

  it("returns null for a zero duration", () => {
    expect(buildReminderRecurrenceRule({ mode: "duration", durationValue: 0, durationUnit: "minutes", nowInstant: NOW })).toBeNull();
  });

  it("returns null for a negative duration", () => {
    expect(buildReminderRecurrenceRule({ mode: "duration", durationValue: -5, durationUnit: "minutes", nowInstant: NOW })).toBeNull();
  });

  it("returns null for a missing duration value", () => {
    expect(buildReminderRecurrenceRule({ mode: "duration", durationValue: null, durationUnit: "minutes", nowInstant: NOW })).toBeNull();
  });

  it("returns null for a non-finite duration value", () => {
    expect(buildReminderRecurrenceRule({ mode: "duration", durationValue: NaN, durationUnit: "minutes", nowInstant: NOW })).toBeNull();
  });

  it("never reads a global clock — identical nowInstant always produces the identical targetInstant", () => {
    const first = buildReminderRecurrenceRule({ mode: "duration", durationValue: 15, durationUnit: "minutes", nowInstant: NOW });
    const second = buildReminderRecurrenceRule({ mode: "duration", durationValue: 15, durationUnit: "minutes", nowInstant: NOW });
    expect(first).toEqual(second);
  });
});

describe("resolveRemainingDurationForEdit", () => {
  const NOW = Date.UTC(2026, 8, 27, 12, 0, 0);

  it("expresses under an hour remaining in minutes", () => {
    expect(resolveRemainingDurationForEdit(NOW + 25 * 60_000, NOW)).toEqual({ value: 25, unit: "minutes" });
  });

  it("expresses an hour or more remaining in whole hours, rounded", () => {
    expect(resolveRemainingDurationForEdit(NOW + 125 * 60_000, NOW)).toEqual({ value: 2, unit: "hours" }); // 125 min ≈ 2.08h -> rounds to 2h
  });

  it("never returns zero minutes — a sub-minute remainder still reads as at least 1", () => {
    expect(resolveRemainingDurationForEdit(NOW + 10_000, NOW)).toEqual({ value: 1, unit: "minutes" });
  });

  it("returns null when the target has already passed (nothing truthful to prefill)", () => {
    expect(resolveRemainingDurationForEdit(NOW - 1, NOW)).toBeNull();
  });

  it("returns null when the target is exactly now", () => {
    expect(resolveRemainingDurationForEdit(NOW, NOW)).toBeNull();
  });
});

describe("resolveDurationValueForUnitChange — Human-test fix Round 1 (duration-unit switching)", () => {
  it("resets 27 minutes -> Hours to exactly 1", () => {
    expect(resolveDurationValueForUnitChange("minutes", "hours", 27)).toBe(1);
  });

  it("resets 2 hours -> Minutes to exactly 1", () => {
    expect(resolveDurationValueForUnitChange("hours", "minutes", 2)).toBe(1);
  });

  it("never mathematically converts the value — a large minutes value under Hours is still exactly 1, not a fraction/rounding of the original", () => {
    expect(resolveDurationValueForUnitChange("minutes", "hours", 90)).toBe(1);
  });

  it("clicking the already-selected unit does not alter the value", () => {
    expect(resolveDurationValueForUnitChange("minutes", "minutes", 27)).toBe(27);
    expect(resolveDurationValueForUnitChange("hours", "hours", 2)).toBe(2);
  });

  it("is a no-op on a same-unit reselection even when the value is null (mid-edit/cleared field)", () => {
    expect(resolveDurationValueForUnitChange("minutes", "minutes", null)).toBeNull();
  });
});

describe("edit initialization preserves the derived remaining duration before any explicit unit change (regression guard)", () => {
  const NOW = Date.UTC(2026, 8, 27, 17, 1, 0);

  it("a relative Reminder created for 30 minutes, edited ~3 minutes later, still derives ~27 minutes remaining — unaffected by the unit-change fix, since resolveDurationValueForUnitChange is never invoked during initialization", () => {
    const createdTargetInstant = NOW - 3 * 60_000 + 30 * 60_000; // created at NOW-3min for a 30-minute duration
    const remaining = resolveRemainingDurationForEdit(createdTargetInstant, NOW);
    expect(remaining).toEqual({ value: 27, unit: "minutes" });
  });
});

describe("saving 'In a duration' after an explicit unit switch resolves the intended target (Human-test fix Round 1, end-to-end via the pure layer)", () => {
  const NOW = Date.UTC(2026, 8, 27, 17, 4, 0);

  it("27 minutes, switched to Hours (resetting to 1), saved -> targetInstant is now + 1 hour, not now + 27 hours", () => {
    const afterSwitch = resolveDurationValueForUnitChange("minutes", "hours", 27);
    const rule = buildReminderRecurrenceRule({ mode: "duration", durationValue: afterSwitch, durationUnit: "hours", nowInstant: NOW });
    expect(rule).toEqual({ type: "relative", targetInstant: NOW + 3_600_000 });
    expect(rule).not.toEqual({ type: "relative", targetInstant: NOW + 27 * 3_600_000 });
  });
});
