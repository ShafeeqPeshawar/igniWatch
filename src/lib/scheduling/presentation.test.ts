import { describe, expect, it } from "vitest";
import {
  formatAlarmDisplayTime,
  formatNextOccurrenceDayLabel,
  formatNextOccurrenceLabel,
  formatRecurrenceSummary,
  resolveMissedOccurrenceForDisplay,
  resolveOccurrenceActionLabel,
  resolveOccurrenceDayLabel,
  resolvePastDueLabel,
} from "./presentation";
import { resolveItemOccurrence } from "./due-resolution";
import { occurrenceKey } from "./occurrence";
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

function makeReminder(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
  return makeAlarm({ id: "r1", kind: "reminder", label: "Call John", ...overrides });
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

  it("shows the exact next-occurrence time for a future, enabled once alarm — unchanged by the Human-test fix", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "24")).toBe("17:00");
  });

  it("Human-test fix (Round 1) — a past/active enabled once alarm shows its actual scheduled clock time, never --:--", () => {
    const now = Date.UTC(2026, 5, 15, 16, 10, 0); // 17:10 BST — after today's 17:00
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "24")).toBe("17:00");
  });

  it("Human-test fix (Round 1) — a past/active enabled once alarm respects the 12-hour format", () => {
    const now = Date.UTC(2026, 5, 15, 16, 10, 0);
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "12")).toBe("5:00 PM");
  });

  it("an enabled daily alarm is unaffected by the fallback (always has a future occurrence, so the fallback branch is unreachable)", () => {
    const now = Date.UTC(2026, 5, 15, 20, 0, 0); // after today's 18:30 — rolls to tomorrow
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "daily", hour: 18, minute: 30 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "24")).toBe("18:30");
  });

  it("an enabled weekly alarm is unaffected by the fallback", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0); // Monday
    const alarm = makeAlarm({ enabled: true, recurrence: { type: "weekly", days: ["wed"], hour: 9, minute: 0 } });
    expect(formatAlarmDisplayTime(alarm, now, TIME_ZONE, "24")).toBe("09:00");
  });

  it("Human-test fix (Round 1) — a future, enabled once Reminder shows its actual next-occurrence time (kind: reminder, unchanged path)", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(formatAlarmDisplayTime(reminder, now, TIME_ZONE, "24")).toBe("17:00");
  });

  it("Human-test fix (Round 1) — a past/active enabled once Reminder retains its scheduled clock time, never --:--", () => {
    const now = Date.UTC(2026, 5, 15, 16, 10, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(formatAlarmDisplayTime(reminder, now, TIME_ZONE, "24")).toBe("17:00");
  });

  it("Human-test fix (Round 1) — a future, enabled relative Reminder shows its resolved target time", () => {
    const now = Date.UTC(2026, 5, 15, 16, 0, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "relative", targetInstant: now + 30 * 60_000 } }); // 16:30 UTC = 17:30 BST
    expect(formatAlarmDisplayTime(reminder, now, TIME_ZONE, "24")).toBe("17:30");
  });

  it("Human-test fix (Round 1) — a past/active enabled relative Reminder retains its stored target time, never --:--", () => {
    const now = Date.UTC(2026, 5, 15, 17, 5, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "relative", targetInstant: now - 5 * 60_000 } }); // target already passed
    expect(formatAlarmDisplayTime(reminder, now, TIME_ZONE, "24")).not.toBe("--:--");
    expect(formatAlarmDisplayTime(reminder, now, TIME_ZONE, "24")).toBe("18:00"); // 17:00 UTC = 18:00 BST
  });
});

describe("resolveOccurrenceDayLabel — Human-test fix (Round 1, ReminderRow day-label fallback)", () => {
  it("returns the same day word as before for a future once Reminder (unchanged path)", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).toBe("Today");
  });

  it("a past/active once Reminder still reads 'Today' — the day word is not dropped merely because the occurrence has arrived", () => {
    const now = Date.UTC(2026, 5, 15, 16, 10, 0); // after 17:00 BST
    const reminder = makeReminder({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).toBe("Today");
  });

  it("a once Reminder scheduled for yesterday (never opened since) truthfully reads a past date, not 'Today'", () => {
    const now = Date.UTC(2026, 5, 16, 8, 0, 0); // June 16 morning
    const reminder = makeReminder({ enabled: true, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).not.toBe("Today");
  });

  it("a future relative Reminder reads 'Today' when the target is later the same day", () => {
    const now = Date.UTC(2026, 5, 15, 16, 0, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "relative", targetInstant: now + 30 * 60_000 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).toBe("Today");
  });

  it("a past/active relative Reminder still reads 'Today' — the target instant is reused directly, no new resolution", () => {
    const now = Date.UTC(2026, 5, 15, 17, 5, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "relative", targetInstant: now - 5 * 60_000 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).toBe("Today");
  });

  it("returns null for a disabled Reminder — existing behavior preserved", () => {
    const now = Date.UTC(2026, 5, 15, 16, 10, 0);
    const reminder = makeReminder({ enabled: false, recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 17, minute: 0 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).toBeNull();
  });

  it("an enabled daily Reminder-shaped rule always has a real future occurrence, so the new fallback branch is unreachable — existing behavior preserved", () => {
    const now = Date.UTC(2026, 5, 15, 8, 0, 0);
    const reminder = makeReminder({ enabled: true, recurrence: { type: "daily", hour: 18, minute: 30 } });
    expect(resolveOccurrenceDayLabel(reminder, now, TIME_ZONE)).toBe("Today"); // has a real future occurrence today
  });
});

// Phase 7D.1 active-vs-missed fix — resolveMissedOccurrenceForDisplay is
// the presentation-level combiner reconciling pure schedule classification
// with session (ringing-runtime) state; see its own doc comment.
describe("resolveMissedOccurrenceForDisplay", () => {
  const definition = makeAlarm();
  const missed = { status: "missed" as const, definition, occurrenceInstant: 1000, occurrenceKey: "a1:1000" };
  const due = { status: "due" as const, definition, occurrenceInstant: 1000, occurrenceKey: "a1:1000" };
  const none = { status: "none" as const };

  it("missed + inactive -> missed displayed", () => {
    expect(resolveMissedOccurrenceForDisplay(missed, new Set())).toEqual(missed);
  });

  it("missed + same key active -> suppressed", () => {
    expect(resolveMissedOccurrenceForDisplay(missed, new Set(["a1:1000"]))).toBeNull();
  });

  it("missed + unrelated key active -> missed displayed", () => {
    expect(resolveMissedOccurrenceForDisplay(missed, new Set(["b1:2000"]))).toEqual(missed);
  });

  it("due -> never missed, regardless of active keys", () => {
    expect(resolveMissedOccurrenceForDisplay(due, new Set())).toBeNull();
    expect(resolveMissedOccurrenceForDisplay(due, new Set(["a1:1000"]))).toBeNull();
  });

  it("none (disabled/handled/no occurrence) -> never missed, regardless of active keys", () => {
    expect(resolveMissedOccurrenceForDisplay(none, new Set())).toBeNull();
    expect(resolveMissedOccurrenceForDisplay(none, new Set(["a1:1000"]))).toBeNull();
  });
});

// Composition-level: the REAL resolveItemOccurrence combined with the
// combiner, reproducing the exact human-reported scenario (an occurrence
// still active in the ringing runtime past its 5-minute grace window) and
// proving the fix resolves it, alongside the genuinely-missed case it must
// continue to display correctly.
describe("resolveMissedOccurrenceForDisplay — composition with the real resolver (Phase 7D.1 active-vs-missed fix)", () => {
  const RESOLVER_TIME_ZONE = "UTC";
  const instant = Date.UTC(2026, 5, 15, 22, 11, 0); // 22:11
  const pastGrace = instant + 10 * 60_000; // 10 minutes later — beyond the 5-minute grace window

  function dailyAlarm(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
    return makeAlarm({
      recurrence: { type: "daily", hour: 22, minute: 11 },
      createdAt: Date.UTC(2026, 5, 1, 0, 0, 0),
      ...overrides,
    });
  }

  it("an occurrence still active in the ringing runtime beyond grace: resolver says missed, presentation suppresses it", () => {
    const alarm = dailyAlarm();
    const resolution = resolveItemOccurrence(alarm, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolution.status).toBe("missed");
    const key = resolution.status === "missed" ? resolution.occurrenceKey : "";
    // Simulates the runtime having kept it active in activeDue since it
    // first became due — never removed merely because a later tick's
    // classification changed.
    const activeKeys = new Set([key]);
    expect(resolveMissedOccurrenceForDisplay(resolution, activeKeys)).toBeNull();
  });

  it("a fresh runtime beyond grace, never activated: resolver says missed and presentation shows it", () => {
    const alarm = dailyAlarm();
    const resolution = resolveItemOccurrence(alarm, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolveMissedOccurrenceForDisplay(resolution, new Set())).toEqual(resolution);
  });

  it("a Dismissed occurrence beyond grace: the resolver no longer produces a displayed missed state at all", () => {
    const key = occurrenceKey("a1", instant);
    const alarm = dailyAlarm({ lastHandledOccurrenceKey: key });
    const resolution = resolveItemOccurrence(alarm, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolution).toEqual({ status: "none" });
    expect(resolveMissedOccurrenceForDisplay(resolution, new Set())).toBeNull();
  });

  it("a Cleared occurrence beyond grace: identical outcome to Dismissed — never displayed again", () => {
    const key = occurrenceKey("a1", instant);
    const alarm = dailyAlarm({ lastHandledOccurrenceKey: key });
    const resolution = resolveItemOccurrence(alarm, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolveMissedOccurrenceForDisplay(resolution, new Set())).toBeNull();
  });

  it("an active A plus a genuinely missed B: A is suppressed, B is displayed", () => {
    const alarmA = dailyAlarm({ id: "a" });
    const alarmB = dailyAlarm({ id: "b" });
    const resolutionA = resolveItemOccurrence(alarmA, pastGrace, RESOLVER_TIME_ZONE);
    const resolutionB = resolveItemOccurrence(alarmB, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolutionA.status).toBe("missed");
    expect(resolutionB.status).toBe("missed");
    const keyA = resolutionA.status === "missed" ? resolutionA.occurrenceKey : "";
    const activeKeys = new Set([keyA]); // only A is active in the runtime; B was never activated
    expect(resolveMissedOccurrenceForDisplay(resolutionA, activeKeys)).toBeNull();
    expect(resolveMissedOccurrenceForDisplay(resolutionB, activeKeys)).toEqual(resolutionB);
  });
});

// Phase 7E.4 — the identical "active beats Overdue" invariant, proven
// end-to-end for a Reminder (kind: "reminder"), reusing the exact same
// resolveItemOccurrence + resolveMissedOccurrenceForDisplay pipeline
// Alarm's own composition tests above already exercise — neither function
// was modified for this phase, and neither reads `.kind` at all, so this
// is a genuine regression proof for ReminderRow's own Overdue badge, not
// a restatement of the Alarm tests above.
describe("resolveMissedOccurrenceForDisplay — composition with the real resolver, Reminder (Phase 7E.4)", () => {
  const RESOLVER_TIME_ZONE = "UTC";
  const instant = Date.UTC(2026, 5, 15, 22, 11, 0);
  const pastGrace = instant + 10 * 60_000; // 10 minutes later — beyond the 5-minute grace window

  function dailyReminder(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
    return makeReminder({
      recurrence: { type: "daily", hour: 22, minute: 11 },
      createdAt: Date.UTC(2026, 5, 1, 0, 0, 0),
      ...overrides,
    });
  }

  it("Reminder past grace + inactive: Overdue is displayed (never 'Missed' wording, per resolvePastDueLabel)", () => {
    const reminder = dailyReminder();
    const resolution = resolveItemOccurrence(reminder, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolution.status).toBe("missed");
    expect(resolveMissedOccurrenceForDisplay(resolution, new Set())).toEqual(resolution);
    expect(resolvePastDueLabel(reminder.kind)).toBe("Overdue");
  });

  it("Reminder past grace + still active in the runtime: NOT Overdue — suppressed exactly like Alarm's Missed suppression", () => {
    const reminder = dailyReminder();
    const resolution = resolveItemOccurrence(reminder, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolution.status).toBe("missed");
    const key = resolution.status === "missed" ? resolution.occurrenceKey : "";
    expect(resolveMissedOccurrenceForDisplay(resolution, new Set([key]))).toBeNull();
  });

  it("a Done Reminder (acknowledged) beyond grace never resurfaces as Overdue", () => {
    const key = occurrenceKey("r1", instant);
    const reminder = dailyReminder({ lastHandledOccurrenceKey: key });
    const resolution = resolveItemOccurrence(reminder, pastGrace, RESOLVER_TIME_ZONE);
    expect(resolution).toEqual({ status: "none" });
    expect(resolveMissedOccurrenceForDisplay(resolution, new Set())).toBeNull();
  });
});

describe("resolveOccurrenceActionLabel (Phase 7E.2 — frozen per Phase 7E.1)", () => {
  it("reads 'Dismiss' for an Alarm", () => {
    expect(resolveOccurrenceActionLabel("alarm")).toBe("Dismiss");
  });

  it("reads 'Done' for a Reminder", () => {
    expect(resolveOccurrenceActionLabel("reminder")).toBe("Done");
  });
});

describe("resolvePastDueLabel (Phase 7E.2 — frozen per Phase 7E.1)", () => {
  it("reads 'Missed' for an Alarm", () => {
    expect(resolvePastDueLabel("alarm")).toBe("Missed");
  });

  it("reads 'Overdue' for a Reminder, never 'Missed'", () => {
    expect(resolvePastDueLabel("reminder")).toBe("Overdue");
    expect(resolvePastDueLabel("reminder")).not.toBe("Missed");
  });
});
