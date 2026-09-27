/**
 * Pure display-text formatting for the Phase 7C1 Alarm UI — "Today ·
 * 18:15", "Tomorrow · 07:30", "Monday · 09:00", "Weekdays", "Mon, Wed,
 * Fri". Composes the existing, unmodified `lib/timezone/timezone-format.ts`
 * (`formatZoneTime`) and `lib/timezone/wall-time.ts`
 * (`currentWallTimeParts`) rather than re-deriving any time/date
 * formatting of its own — this file only ever decides *which words* to
 * show around an already-correctly-computed instant, never how to
 * resolve one. No React, no DOM.
 */

import { currentWallTimeParts } from "@/lib/timezone/wall-time";
import { formatZoneTime, type HourFormat } from "@/lib/timezone/timezone-format";
import { getNextOccurrence, resolveWallClockInstant } from "./occurrence";
import type { MissedOccurrenceResolution, OccurrenceResolution } from "./due-resolution";
import { normalizeWeekdays, type RecurrenceRule, type ScheduledItemDefinition, type ScheduledItemKind, type Weekday } from "./scheduled-item";

const WEEKDAYS_MON_FRI: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri"];

/** Mon/Tue/Wed/... — exported for the custom-day picker UI (Phase 7C1), which needs the same short labels this module's own recurrence summary uses. */
export const WEEKDAY_SHORT_LABEL: Record<Weekday, string> = {
  mon: "Mon",
  tue: "Tue",
  wed: "Wed",
  thu: "Thu",
  fri: "Fri",
  sat: "Sat",
  sun: "Sun",
};

/** Monday/Tuesday/.../Sunday — exported for the same reason as `WEEKDAY_SHORT_LABEL`, used when exactly one day is selected (see `formatRecurrenceSummary`). */
export const WEEKDAY_FULL_LABEL: Record<Weekday, string> = {
  mon: "Monday",
  tue: "Tuesday",
  wed: "Wednesday",
  thu: "Thursday",
  fri: "Friday",
  sat: "Saturday",
  sun: "Sunday",
};

/**
 * How many calendar days ahead `occurrenceInstant`'s date is from `now`'s
 * date, **both read in the same `timeZone`** — never a raw millisecond/
 * hour division, which would misreport the relationship near a day
 * boundary (the same reasoning `lib/timezone/timezone-format.ts`'s own
 * `getDayRelationship` documents, applied here to "days from now" rather
 * than "which of two zones is ahead").
 */
function daysAheadInZone(occurrenceInstant: number, now: number, timeZone: string): number {
  const occurrenceDate = currentWallTimeParts(timeZone, occurrenceInstant);
  const nowDate = currentWallTimeParts(timeZone, now);
  const occurrenceUtcDay = Date.UTC(occurrenceDate.year, occurrenceDate.month - 1, occurrenceDate.day);
  const nowUtcDay = Date.UTC(nowDate.year, nowDate.month - 1, nowDate.day);
  return Math.round((occurrenceUtcDay - nowUtcDay) / 86_400_000);
}

/**
 * "Today" / "Tomorrow" / "Monday" (2-6 days ahead) / "Sep 30" (a week or
 * more ahead, or in the past) — the day-relationship word alone, with no
 * time attached. Exported separately from `formatNextOccurrenceLabel` so
 * a caller that already renders the time as its own large hero element
 * (the Alarm page's "next alarm" display) can show the day word without
 * repeating the time a second time.
 */
export function formatNextOccurrenceDayLabel(occurrenceInstant: number, now: number, timeZone: string): string {
  const daysAhead = daysAheadInZone(occurrenceInstant, now, timeZone);
  if (daysAhead === 0) return "Today";
  if (daysAhead === 1) return "Tomorrow";
  if (daysAhead >= 2 && daysAhead <= 6) {
    return new Intl.DateTimeFormat("en-US", { timeZone, weekday: "long" }).format(new Date(occurrenceInstant));
  }
  return new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric" }).format(new Date(occurrenceInstant));
}

/**
 * "Today · 18:15" / "Tomorrow · 07:30" / "Monday · 09:00" (2-6 days
 * ahead) / "Sep 30 · 07:30" (a week or more ahead, or in the past —
 * deliberately terse rather than a full date, per "avoid verbose
 * technical timezone text in every row"). The time portion always
 * respects `hourFormat`, reusing `formatZoneTime` unmodified.
 */
export function formatNextOccurrenceLabel(occurrenceInstant: number, now: number, timeZone: string, hourFormat: HourFormat): string {
  const dayLabel = formatNextOccurrenceDayLabel(occurrenceInstant, now, timeZone);
  const timeLabel = formatZoneTime(occurrenceInstant, timeZone, hourFormat);
  return `${dayLabel} · ${timeLabel}`;
}

/**
 * "Once" / "Daily" / "Weekdays" / "Mon, Wed, Fri" — a compact, scannable
 * recurrence summary, never a verbose sentence. Wording deliberately
 * matches the Add/Edit Alarm form's own Repeat segmented control
 * (Once/Daily/Weekdays/Custom) so the same recurrence reads identically
 * whether you're setting it or scanning the list afterward (Phase 7C1
 * populated-review refinement — "Every day" read as generic dashboard
 * metadata next to a form that says "Daily"). `"relative"` is handled
 * defensively (`"One-time"`) even though Phase 7C1's Alarm UI never
 * produces it — Reminders (Phase 7E) will.
 */
export function formatRecurrenceSummary(recurrence: RecurrenceRule): string {
  switch (recurrence.type) {
    case "once":
      return "Once";
    case "daily":
      return "Daily";
    case "relative":
      return "One-time";
    case "weekly": {
      const days = normalizeWeekdays(recurrence.days);
      if (days.length === 7) return "Daily";
      if (days.length === 5 && WEEKDAYS_MON_FRI.every((day) => days.includes(day))) return "Weekdays";
      if (days.length === 1) return WEEKDAY_FULL_LABEL[days[0]];
      return days.map((day) => WEEKDAY_SHORT_LABEL[day]).join(", ");
    }
  }
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats a plain wall-clock reading (not tied to a specific instant) per the hour-format preference — used for a disabled alarm's bare recurrence time, which has no live next occurrence to speak of. */
function formatBareClockReading(hour: number, minute: number, hourFormat: HourFormat): string {
  if (hourFormat === "24") return `${pad2(hour)}:${pad2(minute)}`;
  const period = hour < 12 ? "AM" : "PM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${pad2(minute)} ${period}`;
}

/**
 * The single formatted time an Alarm row (and the delete-confirmation
 * dialog, Phase 7C1) show as their hero reading: the actual next
 * occurrence's time for an enabled alarm (the temporally meaningful
 * reading for something that will really fire), or the bare recurrence
 * time for a disabled one (which has no live next occurrence). Kept here,
 * shared, so the row and the delete confirmation can never disagree about
 * "what time is this alarm" — previously duplicated privately inside
 * `AlarmRow` before the delete-confirmation dialog needed the same value.
 */
export function formatAlarmDisplayTime(alarm: ScheduledItemDefinition, now: number, timeZone: string, hourFormat: HourFormat): string {
  if (!alarm.enabled) {
    const rule = alarm.recurrence;
    return rule.type === "relative" ? "--:--" : formatBareClockReading(rule.hour, rule.minute, hourFormat);
  }
  const next = getNextOccurrence(alarm, now - 1, timeZone);
  if (next.status === "occurrence") return formatZoneTime(next.instant, timeZone, hourFormat);

  // Human-test fix (Round 1) — an enabled `once`/`relative` item with no
  // FUTURE occurrence (its single occurrence has arrived or passed) still
  // has a truthful scheduled time worth showing: the stored definition
  // itself, read directly — never a new schedule search, never touching
  // getNextOccurrence's own "no future occurrence" contract. Shared by
  // every caller of this function (Alarm and Reminder alike), so a
  // ringing/past once Alarm and a due/past once or relative Reminder are
  // both fixed by this one change. Daily/weekly are unaffected — an
  // enabled recurring rule always has a future occurrence, so this branch
  // is unreachable for them, preserving their existing behavior exactly.
  const rule = alarm.recurrence;
  if (rule.type === "once") return formatBareClockReading(rule.hour, rule.minute, hourFormat);
  if (rule.type === "relative") return formatZoneTime(rule.targetInstant, timeZone, hourFormat);
  return "--:--";
}

/**
 * The day-label counterpart to `formatAlarmDisplayTime`'s own fallback
 * above (Human-test fix, Round 1) — for `ReminderRow`'s separate day-word
 * ("Today"/"Tomorrow"/...) computation, which previously dropped to `null`
 * for the identical reason (no future occurrence once a `once`/`relative`
 * item's single occurrence has arrived or passed). Reuses the exact same
 * `formatNextOccurrenceDayLabel` bucketing a future occurrence already
 * uses; the only new step is resolving an instant to feed it when there is
 * no future occurrence to supply one — `targetInstant` directly for
 * `relative`, or the same DST-aware `resolveWallClockInstant` resolution
 * `occurrence.ts` already performs internally for a `once` rule's own
 * forward search, now exported for this exact reuse. Returns `null` for
 * daily/weekly (unreachable while enabled) or a genuinely unresolvable
 * `once` date, matching `formatAlarmDisplayTime`'s own final "--:--"
 * fallback for the same cases. Not used by `AlarmRow` this round — its own
 * day-label computation is intentionally left untouched.
 */
export function resolveOccurrenceDayLabel(definition: ScheduledItemDefinition, now: number, timeZone: string): string | null {
  if (!definition.enabled) return null;
  const next = getNextOccurrence(definition, now - 1, timeZone);
  if (next.status === "occurrence") return formatNextOccurrenceDayLabel(next.instant, now, timeZone);

  const rule = definition.recurrence;
  if (rule.type === "relative") return formatNextOccurrenceDayLabel(rule.targetInstant, now, timeZone);
  if (rule.type === "once") {
    const instant = resolveWallClockInstant(rule.hour, rule.minute, rule.date, timeZone);
    return instant === null ? null : formatNextOccurrenceDayLabel(instant, now, timeZone);
  }
  return null;
}

/**
 * Phase 7D.1 fix — the presentation-level combiner that reconciles pure
 * schedule classification (`resolveItemOccurrence`'s result) with *session*
 * state (which occurrence keys are currently active in the ringing
 * runtime, via `useActiveOccurrenceKeys` — never read or computed here;
 * this function stays framework-independent and takes it as a plain
 * `ReadonlySet<string>`). Returns the missed resolution to display, or
 * `null` when nothing should be shown.
 *
 * A row must never present an occurrence as Missed while it is still
 * active in the ringing runtime (the global surface already shows it as
 * ringing, with Dismiss as its only handling action) — the 5-minute grace
 * window governs whether a *not-yet-active* occurrence may still be
 * discovered/activated, never whether an *already-active* one expires; an
 * activated occurrence intentionally stays active until explicit Dismiss,
 * an approved, unchanged Phase 7C2 invariant. Every other resolution
 * status (`"due"`, `"none"`) already reads as "not missed" through
 * `resolveItemOccurrence`'s own status, so this function only ever needs
 * to add one additional check on top of an existing `"missed"` result.
 */
export function resolveMissedOccurrenceForDisplay(
  resolution: OccurrenceResolution,
  activeOccurrenceKeys: ReadonlySet<string>,
): MissedOccurrenceResolution | null {
  if (resolution.status !== "missed") return null;
  if (activeOccurrenceKeys.has(resolution.occurrenceKey)) return null;
  return resolution;
}

/**
 * Phase 7E.2 — the frozen per-kind acknowledgement verb (docs/ARCHITECTURE.md,
 * "Phase 7E.1"): Alarm reads **Dismiss**, Reminder reads **Done**. Both
 * verbs route through the identical, unmodified `acknowledgeOccurrence`
 * primitive (`scheduled-item.ts`) — this function only decides *which word
 * to show*, never how acknowledgement itself works, and is deliberately
 * this small rather than a lookup table/strategy object, since there are
 * exactly two kinds and neither is likely to grow a third meaning. Not yet
 * wired into any component — `AlarmRow`/`AlarmRingingSurface` still show
 * their own hardcoded "Dismiss" text, unchanged this phase (no Alarm UI is
 * touched in 7E.2); a future Reminder-facing surface (7E.3/7E.4) calls this
 * to avoid a scattered `kind === "reminder" ? "Done" : "Dismiss"` check in
 * component code.
 */
export function resolveOccurrenceActionLabel(kind: ScheduledItemKind): "Dismiss" | "Done" {
  return kind === "reminder" ? "Done" : "Dismiss";
}

/**
 * Phase 7E.2 — the frozen per-kind past-due term (docs/ARCHITECTURE.md,
 * "Phase 7E.1"): Alarm reads **Missed**, Reminder reads **Overdue** — never
 * "Missed" in Reminder-facing UI. Purely a word choice on top of the
 * already-frozen, unmodified Phase 7D.1 invariant this module's own
 * `resolveMissedOccurrenceForDisplay` already implements (schedule-missed
 * AND not currently active in the authoritative runtime) — this function
 * takes no occurrence/resolution input at all, since the *classification*
 * is already fully decided elsewhere; it only ever answers "what word for
 * this kind." Not yet wired into `AlarmRow`, whose "Missed" text remains
 * its own hardcoded literal, unchanged this phase.
 */
export function resolvePastDueLabel(kind: ScheduledItemKind): "Missed" | "Overdue" {
  return kind === "reminder" ? "Overdue" : "Missed";
}
