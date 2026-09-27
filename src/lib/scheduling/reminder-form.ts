/**
 * Pure UI-facing helpers for the Phase 7E.3 Add/Edit Reminder form —
 * mirrors `alarm-form.ts`'s own "keep the one part of the form with real
 * conditional logic unit-testable without rendering anything" discipline.
 * No React, no DOM. Never re-validates domain correctness itself (a real
 * calendar date, a positive duration) beyond what's needed to decide
 * whether a `RecurrenceRule` can be built at all — `createScheduledItem`/
 * `updateScheduledItem` remain the single source of truth for that,
 * exactly like `alarm-form.ts`'s own `buildRecurrenceRule`.
 *
 * **Deliberately separate from `alarm-form.ts`**, not an extension of it —
 * per the Phase 7E.1 freeze, Reminder MVP creation exposes exactly two
 * modes (`once`/`relative`), never Alarm's four (Once/Daily/Weekdays/
 * Custom); a shared `RecurrenceMode` type would need to represent modes
 * that don't exist for the other kind, and `buildRecurrenceRule`'s own
 * switch would need Reminder-only branches bolted onto Alarm's form
 * logic — exactly the "over-abstraction" this phase was told to avoid.
 * `formatCalendarDateIso`/`parseCalendarDateIso` (kind-agnostic date-input
 * shape helpers) are reused directly from `alarm-form.ts`, unmodified.
 */

import type { CalendarDate, RecurrenceRule } from "./scheduled-item";

/**
 * The two Reminder creation modes, per the Phase 7E.1 freeze — never
 * `"daily"`/`"weekly"`/`"weekdays"`/`"custom"`, which remain Alarm-only in
 * the creation UI. Named after user-facing concepts, not the underlying
 * `RecurrenceRule.type` values ("once"/"relative") the form must never
 * expose as vocabulary.
 */
export type ReminderMode = "at-time" | "duration";

export type DurationUnit = "minutes" | "hours";

/**
 * The mode a stored `RecurrenceRule` corresponds to, for initializing the
 * edit form. Defensive for `"daily"`/`"weekly"` (falls back to
 * `"at-time"`) — the Reminder creation UI never produces either, exactly
 * mirroring `alarm-form.ts`'s own `recurrenceModeOf`'s defensive handling
 * of a rule shape its own UI never produces.
 */
export function reminderModeOf(rule: RecurrenceRule): ReminderMode {
  return rule.type === "relative" ? "duration" : "at-time";
}

/** "At a date and time" / "In a duration" — the frozen mode labels, and the subtle per-row type indicator (Phase 7E.1 §O). Exported so the row/form never hardcode this string mapping independently. */
export function reminderModeLabel(mode: ReminderMode): string {
  return mode === "duration" ? "In a duration" : "At a date and time";
}

export type BuildReminderRecurrenceInput =
  | { mode: "at-time"; hour: number | null; minute: number | null; date: CalendarDate | null }
  | { mode: "duration"; durationValue: number | null; durationUnit: DurationUnit; nowInstant: number };

/**
 * Builds a `RecurrenceRule` from the form's current state, or `null` if
 * incomplete/invalid (missing time/date, or a non-positive/non-finite
 * duration) — the form's save handler treats `null` as "show a validation
 * message," mirroring `alarm-form.ts`'s own `buildRecurrenceRule` contract
 * exactly. The `"duration"` branch is the one place `targetInstant` is
 * ever computed — resolved once, from the caller-supplied `nowInstant`
 * (never read internally, keeping this function pure), per the frozen
 * `relative` semantics: immutable from this point on, never recalculated
 * on reload.
 */
export function buildReminderRecurrenceRule(input: BuildReminderRecurrenceInput): RecurrenceRule | null {
  if (input.mode === "at-time") {
    if (input.hour === null || input.minute === null || input.date === null) return null;
    return { type: "once", date: input.date, hour: input.hour, minute: input.minute };
  }

  if (input.durationValue === null || !Number.isFinite(input.durationValue) || input.durationValue <= 0) return null;
  const multiplierMs = input.durationUnit === "hours" ? 3_600_000 : 60_000;
  return { type: "relative", targetInstant: input.nowInstant + input.durationValue * multiplierMs };
}

/**
 * Phase 7E.1 §Q, Option A — editing a `relative` Reminder shows its
 * currently-remaining duration (`targetInstant - now`), never a fabricated
 * "original" value the domain never stored. Rounds to the smallest unit
 * that reads naturally: minutes under an hour, whole hours (minimum 1)
 * otherwise. Returns `null` when the target has already passed (nothing
 * truthful to prefill — the edit form falls back to its own "add" default
 * in that case, exactly like a blank field), so this can never surface a
 * negative or zero duration.
 */
export function resolveRemainingDurationForEdit(targetInstant: number, nowInstant: number): { value: number; unit: DurationUnit } | null {
  const remainingMs = targetInstant - nowInstant;
  if (remainingMs <= 0) return null;
  const remainingMinutes = Math.round(remainingMs / 60_000);
  if (remainingMinutes < 60) return { value: Math.max(1, remainingMinutes), unit: "minutes" };
  const remainingHours = Math.round(remainingMs / 3_600_000);
  return { value: Math.max(1, remainingHours), unit: "hours" };
}

/**
 * Human-test fix (Round 1) — the fix for the confirmed duration-unit
 * defect: `durationValue` and `durationUnit` were independent form state,
 * so switching units (e.g. a pre-filled "27" remaining minutes, then
 * clicking "Hours") silently reinterpreted the unchanged number under the
 * new unit, producing a duration the user never intended (27 hours instead
 * of 1). Per the frozen UX decision, an explicit unit change always resets
 * the number to 1 — never a mathematical conversion (no decimal-conversion
 * complexity, simple and predictable, the user enters the number they
 * actually want for the newly-selected unit). Selecting the
 * already-current unit is a no-op: the value is returned unchanged, so a
 * caller that (defensively) invokes this even for a same-unit reselection
 * can never lose the user's in-progress number. Pure and exported so the
 * Reminder form/controller (`ReminderFormDialog`, which owns this combined
 * semantic change) can be tested without rendering anything — the generic,
 * presentation-only `DurationInput` never needs to know this rule exists.
 */
export function resolveDurationValueForUnitChange(
  currentUnit: DurationUnit,
  nextUnit: DurationUnit,
  currentValue: number | null,
): number | null {
  return nextUnit === currentUnit ? currentValue : 1;
}
