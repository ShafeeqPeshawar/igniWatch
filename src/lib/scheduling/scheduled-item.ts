/**
 * Core scheduling domain types and pure state transitions for the
 * Alarms & Reminders feature (Phase 7B) — shared by both `kind`s, per
 * the Phase 7A architecture decision (docs/ARCHITECTURE.md, "Phase 7A —
 * Reminders & Alarms: Planning"). Framework-independent by the same
 * discipline as every other lib/ module in this codebase: no React, no
 * `window`/`document`/`localStorage`, no `Date.now()`, no
 * `crypto.randomUUID()` — every function takes its inputs explicitly and
 * returns a plain value. Caller-supplied `id`s only (mirroring
 * `lib/timezone/saved-location.ts`'s own "nothing reads global state"
 * discipline) — id generation belongs to the future Phase 7C hook, the
 * same way `generateLocationId` lives in `use-world-clock.ts`, never in
 * `saved-location.ts` itself.
 *
 * This module intentionally has no audio/ringing/notification code of
 * any kind — see `lib/audio/*` for that (unchanged, untouched by Phase
 * 7). It does import two *types* (never runtime code) from `lib/audio`
 * for the optional per-item sound/ring-duration override fields — see
 * the doc comment on those fields below for the exact reuse boundary.
 *
 * `ScheduledItemDefinition.createdAt` (Phase 7B.1) is this module's
 * **scheduling-existence boundary** — see the field's own doc comment
 * and `occurrence.ts`'s `createScheduledItem`/`getNextOccurrence`/
 * `getMostRecentOccurrenceAtOrBefore` for how it's produced and
 * enforced.
 */

import type { CompletionSoundId } from "@/lib/audio/completion-sounds";
import type { RingDurationId } from "@/lib/audio/alarm-schedule";

// --- Weekday -----------------------------------------------------------

/**
 * A string-literal weekday, not a numeric 0-6 index — deliberately, to
 * avoid the classic "which day is 0" ambiguity (JS `Date#getDay()` uses
 * Sunday=0; ISO 8601 uses Monday=1; neither is self-evident from a bare
 * number). Self-documenting in persisted JSON and in tests, matching
 * this codebase's existing preference for explicit string-literal
 * unions over magic numbers (`CompletionSoundId`, `RingDurationId`,
 * `AlarmStatus`, etc.).
 */
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

/** Canonical Monday-first order (ISO 8601 convention) — the order every normalized `Weekday[]` is sorted into, and the order "Weekdays" (Mon-Fri) reads as a contiguous prefix of. */
export const WEEKDAY_ORDER: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

const WEEKDAY_SET = new Set<string>(WEEKDAY_ORDER);

export function isWeekday(value: unknown): value is Weekday {
  return typeof value === "string" && WEEKDAY_SET.has(value);
}

/** De-duplicates and sorts into `WEEKDAY_ORDER` — deterministic regardless of input order or repeats. */
export function normalizeWeekdays(days: readonly Weekday[]): Weekday[] {
  const unique = new Set(days);
  return WEEKDAY_ORDER.filter((day) => unique.has(day));
}

// --- Calendar date -------------------------------------------------------

/** `month` is 1-12 (not JS's 0-indexed `Date#getMonth()`) — matches `lib/timezone/wall-time.ts`'s own `WallTimeParts` convention, so the two modules never disagree about what "month 3" means. */
export type CalendarDate = {
  year: number;
  month: number;
  day: number;
};

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  return month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
}

/**
 * Rejects a calendar date shape like "February 31" outright, rather than
 * letting `Date` silently roll it into March. This is deliberately a
 * *small, independent* reimplementation of the identical check
 * `lib/timezone/wall-time.ts` already has internally (`isValidCalendarDate`,
 * not exported) — not a duplication of DST/timezone-resolution logic
 * (there is none here; leap-year/days-in-month is timezone-independent
 * Gregorian calendar arithmetic), and deliberately *not* achieved by
 * modifying `wall-time.ts` to export its private helper, since Phase 7A's
 * own instructions were explicit not to touch existing timezone behaviour
 * merely to make this phase easier. `getNextOccurrence`'s actual instant
 * resolution below still delegates 100% to the real, unmodified
 * `resolveWallTime` — this function only validates *shape*, before any
 * timezone is even in scope.
 */
export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year)) return false;
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(day) || day < 1) return false;
  return day <= daysInMonth(year, month);
}

export function isValidHour(hour: number): boolean {
  return Number.isInteger(hour) && hour >= 0 && hour <= 23;
}

export function isValidMinute(minute: number): boolean {
  return Number.isInteger(minute) && minute >= 0 && minute <= 59;
}

// --- Recurrence ----------------------------------------------------------

/**
 * The persisted model preserves scheduling *intent* — three genuinely
 * different temporal semantics, never flattened into one shape (Phase 7A,
 * "Time model"):
 *
 * - `"once"`/`"daily"`/`"weekly"` are all **wall-clock** — resolved fresh
 *   against whatever IANA zone the device currently reports, every time
 *   an occurrence is computed (see `occurrence.ts`). `"once"` additionally
 *   fixes a calendar date at creation (never recomputed as "tomorrow"
 *   again); `"daily"`/`"weekly"` store no date at all, since "the next
 *   matching day" is always computed fresh.
 * - `"relative"` is the one **absolute-instant** case: resolved exactly
 *   once, at creation, to `targetInstant` (an epoch-ms number) — no
 *   timezone is ever consulted for it again, by construction, so no
 *   timezone/DST change of any kind can affect it.
 *
 * "Weekdays" (Mon-Fri) and "selected days" are both just `"weekly"` with
 * different `days` sets — a UI preset, not a fifth variant.
 */
export type RecurrenceRule =
  | { type: "once"; date: CalendarDate; hour: number; minute: number }
  | { type: "daily"; hour: number; minute: number }
  | { type: "weekly"; days: readonly Weekday[]; hour: number; minute: number }
  | { type: "relative"; targetInstant: number };

/**
 * Structural equality, not reference equality — two independently-built
 * `"weekly"` rules with the same days in a different order are still
 * equal (compared through `normalizeWeekdays`, the same canonicalization
 * every other weekly comparison in this domain already uses). Used by
 * `occurrence.ts`'s `updateScheduledItem` to decide whether an edit
 * actually changed the recurrence (and therefore needs to move
 * `scheduleEffectiveFrom` forward) — kept here, next to
 * `isValidRecurrenceRule`, since both are core `RecurrenceRule`
 * operations, not edit-specific ones.
 */
export function recurrenceRulesEqual(a: RecurrenceRule, b: RecurrenceRule): boolean {
  if (a.type !== b.type) return false;
  switch (a.type) {
    case "once": {
      const other = b as Extract<RecurrenceRule, { type: "once" }>;
      return (
        a.hour === other.hour &&
        a.minute === other.minute &&
        a.date.year === other.date.year &&
        a.date.month === other.date.month &&
        a.date.day === other.date.day
      );
    }
    case "daily": {
      const other = b as Extract<RecurrenceRule, { type: "daily" }>;
      return a.hour === other.hour && a.minute === other.minute;
    }
    case "weekly": {
      const other = b as Extract<RecurrenceRule, { type: "weekly" }>;
      if (a.hour !== other.hour || a.minute !== other.minute) return false;
      const normalizedA = normalizeWeekdays(a.days);
      const normalizedB = normalizeWeekdays(other.days);
      return normalizedA.length === normalizedB.length && normalizedA.every((day, index) => day === normalizedB[index]);
    }
    case "relative": {
      const other = b as Extract<RecurrenceRule, { type: "relative" }>;
      return a.targetInstant === other.targetInstant;
    }
  }
}

export function isValidRecurrenceRule(rule: RecurrenceRule): boolean {
  switch (rule.type) {
    case "once":
      return isValidCalendarDate(rule.date.year, rule.date.month, rule.date.day) && isValidHour(rule.hour) && isValidMinute(rule.minute);
    case "daily":
      return isValidHour(rule.hour) && isValidMinute(rule.minute);
    case "weekly":
      return (
        rule.days.length > 0 &&
        rule.days.every((day) => isWeekday(day)) &&
        isValidHour(rule.hour) &&
        isValidMinute(rule.minute)
      );
    case "relative":
      return Number.isFinite(rule.targetInstant);
  }
}

// --- Scheduled item --------------------------------------------------------

export type ScheduledItemKind = "alarm" | "reminder";

/**
 * Phase 7E.2 — the frozen Reminder-creation defaults (docs/ARCHITECTURE.md,
 * "Phase 7E.1"), as plain, directly-testable constants rather than a
 * factory/builder — there is no existing "default scheduled item" factory
 * anywhere in this codebase for Alarm to mirror either (Alarm's own
 * defaults live as plain literals inline in `AlarmFormDialog`'s own
 * `useState` initializers), so introducing one now, for Reminder alone,
 * would be a new abstraction this phase doesn't need. These two constants
 * exist only because their *values* encode a non-obvious business rule
 * (which `CompletionSoundId`/`RingDurationId` literal means "off"/"plays
 * once") that a future 7E.3 form should reference by name rather than
 * repeat as a bare string literal — exactly the same reason
 * `DEFAULT_COMPLETION_SOUND`/`DEFAULT_RING_DURATION` already exist as
 * plain exported constants in `lib/audio/*` for Alarm's own defaults.
 * `kind: "reminder"`/`enabled: true`/`notify: false` need no equivalent
 * constant — they're self-evident literals with no cross-module meaning
 * to encode.
 */
export const REMINDER_DEFAULT_SOUND_ID: CompletionSoundId = "none";
export const REMINDER_DEFAULT_RING_DURATION: RingDurationId = "once";

export type ScheduledItemDefinition = {
  /** Caller-supplied, stable across the item's lifetime — never generated inside this module. */
  id: string;
  kind: ScheduledItemKind;
  /**
   * Optional and may be empty for `"alarm"` ("07:30" alone is a complete,
   * valid alarm) — required and non-empty (after trimming) for
   * `"reminder"`, since a Reminder is message/task-driven by definition.
   * Always the trimmed value — see `normalizeLabel`.
   */
  label: string;
  recurrence: RecurrenceRule;
  enabled: boolean;
  /**
   * Optional per-item overrides of the global sound/ring-duration
   * preference. Reusing `lib/audio`'s own `CompletionSoundId`/
   * `RingDurationId` *types* (a `import type`, erased entirely at
   * compile time — zero runtime import, zero coupling to `lib/audio`'s
   * actual imperative code) avoids re-declaring the same literal-string
   * unions a second time, while keeping this module's only connection to
   * `lib/audio` a type-level one. `undefined` means "no override, use
   * whichever global preference applies" — never a specific default
   * baked in here (the default itself, `"30s"`, is `lib/audio`'s own
   * `DEFAULT_RING_DURATION`, unrelated to this module).
   */
  soundId?: CompletionSoundId;
  ringDuration?: RingDurationId;
  notify: boolean;
  /**
   * The immutable instant this definition came into existence (epoch
   * ms) — the definition's **scheduling-existence boundary** (Phase
   * 7B.1). `occurrence.ts`'s `getNextOccurrence`/
   * `getMostRecentOccurrenceAtOrBefore` never return an occurrence whose
   * instant is earlier than this, for *any* recurrence type — this is
   * what makes it structurally impossible for a newly-created recurring
   * (or one-time/relative) item to resolve an occurrence from before it
   * existed and surface it as Due/Missed. Set once, at creation (see
   * `occurrence.ts`'s `createScheduledItem`), and never changed
   * afterwards — not by `setEnabled`, not by a future edit flow. There
   * is deliberately no generic `updatedAt`/audit-metadata sibling field;
   * `scheduleEffectiveFrom` below is a second, equally narrow boundary
   * field for a genuinely different purpose (recurrence-edit
   * correctness), not general record-keeping.
   */
  createdAt: number;
  /**
   * **Phase 7C1.** `null` until the definition's `recurrence` has
   * actually been edited (via `occurrence.ts`'s `updateScheduledItem`);
   * from that point on, the instant of the most recent recurrence edit.
   * Solves the edit-time counterpart of `createdAt`'s creation-boundary
   * problem: editing a daily alarm's time from 07:30 to 09:00 at 09:15
   * must not make the newly-described 09:00 occurrence appear
   * immediately Missed, since that occurrence never existed under the
   * *old* rule and the definition wasn't scheduled for it before the
   * edit. `getNextOccurrence`/`getMostRecentOccurrenceAtOrBefore` use
   * `scheduleEffectiveFrom ?? createdAt` as their floor — a definition
   * whose recurrence has never been edited behaves exactly as it always
   * has (falls through to `createdAt`, Phase 7B.1's original,
   * unmodified guarantee); only an *edited* definition gets the extra,
   * later floor. This is deliberately **not** a generic `updatedAt`:
   * editing the label, sound, ring duration, or `notify` alone leaves it
   * untouched — it only ever moves when the *recurrence* itself
   * changes, because only a recurrence change can newly describe an
   * occurrence the definition wasn't previously scheduled for.
   */
  scheduleEffectiveFrom: number | null;
  /**
   * The `OccurrenceKey` (see `occurrence.ts`) of the most recently
   * dismissed *or* missed-acknowledged occurrence for this definition —
   * `null` if none yet. This single field is the entire "occurrence
   * identity" bookkeeping this domain needs; see `acknowledgeOccurrence`
   * below and `due-resolution.ts` for how it prevents re-surfacing an
   * already-handled occurrence. Always `null` for a freshly created item
   * (`createScheduledItem`) — the `createdAt` floor above, not a
   * pre-seeded key, is what now prevents a pre-existing occurrence from
   * being mistaken for a new one; no UI workaround is needed.
   */
  lastHandledOccurrenceKey: string | null;
};

/**
 * Trims whitespace and applies the kind-specific requirement: an Alarm's
 * trimmed-empty label normalizes to `""` (valid — "07:30" with no text is
 * a complete alarm); a Reminder's trimmed-empty label is rejected
 * (`ok: false`) — whitespace-only is exactly as invalid as literally
 * empty, since `.trim()` reduces both to the same string.
 */
export function normalizeLabel(kind: ScheduledItemKind, rawLabel: string): { ok: true; label: string } | { ok: false } {
  const trimmed = rawLabel.trim();
  if (kind === "reminder" && trimmed.length === 0) return { ok: false };
  return { ok: true, label: trimmed };
}

/**
 * Whole-definition validity: recurrence shape plus the kind-specific
 * label requirement. Does **not** re-trim `label` — callers are expected
 * to have already produced it via `normalizeLabel` (or an equally strict
 * equivalent) before constructing a `ScheduledItemDefinition`; this is a
 * final, cheap structural check (e.g. for something read back out of
 * persistence), not the primary place trimming happens.
 */
export function isValidScheduledItemDefinition(definition: ScheduledItemDefinition): boolean {
  if (!Number.isFinite(definition.createdAt)) return false;
  if (definition.scheduleEffectiveFrom !== null && !Number.isFinite(definition.scheduleEffectiveFrom)) return false;
  if (definition.kind === "reminder" && definition.label.trim().length === 0) return false;
  return isValidRecurrenceRule(definition.recurrence);
}

/** Changes only `enabled`. Deliberately leaves `lastHandledOccurrenceKey` untouched in both directions — re-enabling a recurring item must not cause its most-recently-handled occurrence to spuriously re-surface, and there is no correctness reason to reset it (a stale key simply becomes irrelevant once real time moves past the occurrence it names anyway). */
export function setEnabled(definition: ScheduledItemDefinition, enabled: boolean): ScheduledItemDefinition {
  return { ...definition, enabled };
}

/**
 * The one pure primitive both Dismiss and Missed-acknowledgement use
 * (Phase 7A: "This same domain primitive should later support Dismiss
 * and Missed acknowledgement") — updates `lastHandledOccurrenceKey` only,
 * never any other field. No Snooze support of any kind (Phase 7A:
 * approved deferral, no speculative fields).
 */
export function acknowledgeOccurrence(definition: ScheduledItemDefinition, occurrenceKey: string): ScheduledItemDefinition {
  return { ...definition, lastHandledOccurrenceKey: occurrenceKey };
}
