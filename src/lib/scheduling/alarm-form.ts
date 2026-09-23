/**
 * Pure UI-facing helpers for the Phase 7C1 Add/Edit Alarm form — converts
 * between the form's own compact "recurrence mode" concept
 * (Once/Daily/Weekdays/Custom, the segmented control the user actually
 * sees) and the domain's real `RecurrenceRule`, plus calendar-date <->
 * ISO-string conversion for the native `<input type="date">` the Once
 * mode uses. No React, no DOM — kept separate from the dialog component so
 * this mapping (the one part of the form with real conditional logic) is
 * unit-testable without rendering anything. Never re-validates domain
 * correctness itself (a real calendar date, a time not already past) —
 * `createScheduledItem`/`updateScheduledItem` remain the single source of
 * truth for that.
 */

import type { CalendarDate, RecurrenceRule, Weekday } from "./scheduled-item";

export type RecurrenceMode = "once" | "daily" | "weekdays" | "custom";

const WEEKDAYS_MON_FRI: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri"];

/**
 * The mode a stored `RecurrenceRule` corresponds to, for initializing the
 * form when editing an existing alarm. `"weekly"` with exactly Mon-Fri
 * reads as `"weekdays"`; any other `"weekly"` set (including all seven
 * days, or a single day) reads as `"custom"`. `"relative"` is handled
 * defensively (falls back to `"custom"`) — the Alarm form itself never
 * produces it; Reminders (Phase 7E) will.
 */
export function recurrenceModeOf(rule: RecurrenceRule): RecurrenceMode {
  if (rule.type === "once") return "once";
  if (rule.type === "daily") return "daily";
  if (rule.type === "relative") return "custom";
  const days = new Set(rule.days);
  if (days.size === WEEKDAYS_MON_FRI.length && WEEKDAYS_MON_FRI.every((day) => days.has(day))) return "weekdays";
  return "custom";
}

/** The Custom-mode weekday selection a stored rule corresponds to — `[]` for any non-weekly rule. */
export function customDaysOf(rule: RecurrenceRule): Weekday[] {
  return rule.type === "weekly" ? [...rule.days] : [];
}

export type BuildRecurrenceInput = {
  mode: RecurrenceMode;
  hour: number | null;
  minute: number | null;
  onceDate: CalendarDate | null;
  customDays: readonly Weekday[];
};

/**
 * Builds a `RecurrenceRule` from the form's current state, or `null` if
 * the input is incomplete (missing time, missing/malformed once-date, or
 * no custom day selected) — the form's save handler treats `null` as "show
 * a validation message," and never submits it to `createScheduledItem`/
 * `updateScheduledItem`.
 */
export function buildRecurrenceRule(input: BuildRecurrenceInput): RecurrenceRule | null {
  const { mode, hour, minute, onceDate, customDays } = input;
  if (hour === null || minute === null) return null;

  switch (mode) {
    case "once":
      return onceDate === null ? null : { type: "once", date: onceDate, hour, minute };
    case "daily":
      return { type: "daily", hour, minute };
    case "weekdays":
      return { type: "weekly", days: WEEKDAYS_MON_FRI, hour, minute };
    case "custom":
      return customDays.length === 0 ? null : { type: "weekly", days: customDays, hour, minute };
  }
}

/** "2026-06-15" — the exact shape `<input type="date">` reads and writes. */
export function formatCalendarDateIso(date: CalendarDate): string {
  const mm = String(date.month).padStart(2, "0");
  const dd = String(date.day).padStart(2, "0");
  return `${date.year}-${mm}-${dd}`;
}

/**
 * Parses `<input type="date">`'s own "YYYY-MM-DD" value — `null` for
 * anything malformed or empty (the field was cleared, or is mid-edit).
 * Shape only, matching `isValidCalendarDate`'s own division of labour —
 * real calendar validity is applied downstream by `createScheduledItem`/
 * `updateScheduledItem`.
 */
export function parseCalendarDateIso(iso: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}
