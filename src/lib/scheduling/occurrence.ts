/**
 * Occurrence resolution for the scheduling domain (Phase 7B) — pure
 * functions that turn a `RecurrenceRule` plus a reference instant/IANA
 * zone into a concrete occurrence, built entirely on the existing,
 * unmodified `resolveWallTime`/`currentWallTimeParts`
 * (`lib/timezone/wall-time.ts`) and `Weekday`/`CalendarDate`
 * (`scheduled-item.ts`). No new DST/timezone-offset math of any kind —
 * every ambiguous/nonexistent decision below is a choice of *which
 * already-computed, already-verified `resolveWallTime` candidate to
 * use*, per the Phase 7A-approved policies.
 *
 * Two directions, answering two different questions, built on one shared
 * internal walker:
 *
 * - `getNextOccurrence(definition, afterInstant, timeZone)` — "when does
 *   this next fire, strictly after `afterInstant`?" (forward-looking;
 *   the "View next occurrence" MVP capability's eventual data source).
 * - `getMostRecentOccurrenceAtOrBefore(definition, referenceInstant,
 *   timeZone)` — "what is the single most recent occurrence at or before
 *   `referenceInstant`?" (backward-looking; `due-resolution.ts`'s only
 *   consumer). This exists specifically because of the "IMPORTANT
 *   RECURRING MISSED-ITEM PROBLEM" Phase 7A flagged: due/missed
 *   reconciliation must never walk through — or persist — weeks of
 *   historical occurrences for a long-enabled recurring alarm. Both
 *   directions are bounded to at most 8 candidate calendar dates
 *   (`daily`: today/yesterday or today/tomorrow; `weekly`: at most one
 *   full week either direction) — never proportional to how long a
 *   definition has existed.
 *
 * Neither function reads `enabled` — occurrence math is agnostic to
 * whether the definition is currently active; that gating is
 * `due-resolution.ts`'s job, not this module's.
 *
 * **Creation-existence boundary (Phase 7B.1).** Both search directions
 * additionally require `instant >= definition.createdAt` — intrinsically,
 * inside the shared `resolveByRule` walker, for *every* recurrence type,
 * not as an optional filter a caller could forget to apply. This is what
 * makes it structurally impossible for a newly-created recurring item
 * (e.g. a daily 07:30 alarm created at 15:00) to resolve *today's*
 * already-passed 07:30 and surface it as Missed — the walker simply never
 * returns an occurrence earlier than the definition's own existence.
 * `createScheduledItem` below is the sanctioned way to produce a
 * definition with the correct `createdAt` baked in from the start, so no
 * caller ever needs to "pre-seed `lastHandledOccurrenceKey` with the
 * previous occurrence" — that workaround is superseded entirely by this
 * boundary and must not be reintroduced.
 *
 * **Edit-existence boundary (Phase 7C1).** The floor both search
 * directions use is actually `definition.scheduleEffectiveFrom ??
 * definition.createdAt`, not `createdAt` alone — see that field's own
 * doc comment in `scheduled-item.ts`. A never-edited definition has
 * `scheduleEffectiveFrom: null`, so this falls straight through to
 * `createdAt` and behaves exactly as Phase 7B.1 originally shipped;
 * only a definition whose recurrence has actually been *edited* (via
 * `updateScheduledItem` below) gets a later floor, solving the
 * equivalent problem at edit time that `createdAt` solves at creation
 * time: editing a daily alarm from 07:30 to 09:00 at 09:15 must not
 * make the newly-described 09:00 occurrence appear immediately Missed.
 *
 * **Exact-tie boundary, chosen and tested explicitly:** `>=` is
 * **inclusive** — an occurrence at the exact same instant as `createdAt`
 * *is* eligible. Chosen as the least-surprising option: if a user creates
 * an alarm for a wall-clock time that happens to be the literal current
 * moment, the alarm firing right away reads as correct behaviour, not as
 * a skipped occurrence lost to a millisecond-precision tie no human could
 * ever deliberately aim for. This mirrors the same "ties resolve in
 * favour of firing" choice `due-resolution.ts`'s own grace-window
 * boundary already makes (exactly-at-the-boundary is Due, not Missed).
 */

import { currentWallTimeParts, resolveWallTime } from "@/lib/timezone/wall-time";
import type { CompletionSoundId } from "@/lib/audio/completion-sounds";
import type { RingDurationId } from "@/lib/audio/alarm-schedule";
import {
  WEEKDAY_ORDER,
  isValidRecurrenceRule,
  normalizeLabel,
  recurrenceRulesEqual,
  type CalendarDate,
  type RecurrenceRule,
  type ScheduledItemDefinition,
  type ScheduledItemKind,
  type Weekday,
} from "./scheduled-item";

/** The maximum number of candidate calendar dates either search direction ever inspects for a `"weekly"` rule — a full week guarantees hitting every weekday at least once. */
const MAX_WEEKLY_SEARCH_DAYS = 7;

export type OccurrenceResult = { status: "occurrence"; instant: number; key: string } | { status: "none" };

/**
 * `(definitionId, occurrenceInstant)` — deterministic, serializable,
 * equality-comparable via `===`. Two different occurrences of the *same*
 * definition can never collide (recurrence only ever advances forward);
 * two *different* definitions never collide even if their instants
 * happen to coincide, since the id is embedded. Labels are deliberately
 * never part of identity — editing a label must not change which
 * occurrence is "the same" one.
 *
 * **Deliberately opaque (audited, Phase 7B.1):** every consumer in this
 * codebase only ever *constructs* a key (here), *persists* it
 * (`lastHandledOccurrenceKey`), or *compares* it with `===`
 * (`due-resolution.ts`) — nothing anywhere parses a key back into its
 * `definitionId`/`occurrenceInstant` parts. Because of that, the `:`
 * delimiter never needs to be unambiguous against characters that might
 * legally appear inside a caller-supplied `id` — there is nothing to
 * disambiguate. If a future caller ever needs to parse a key, this
 * comment is the signal to revisit the representation (e.g. a delimiter
 * that cannot appear in a `crypto.randomUUID()`-shaped id, or a
 * structured `{definitionId, occurrenceInstant}` tuple instead of a
 * string) rather than assuming today's opaque string stays safe to split
 * on `:`.
 */
export function occurrenceKey(definitionId: string, occurrenceInstant: number): string {
  return `${definitionId}:${occurrenceInstant}`;
}

/** Pure Gregorian-calendar date arithmetic (never a timezone/instant resolution) — used only to step to a neighbouring calendar date before that date's wall-clock reading is resolved through `resolveWallTime`. */
function addDays(date: CalendarDate, deltaDays: number): CalendarDate {
  const utcMs = Date.UTC(date.year, date.month - 1, date.day) + deltaDays * 86_400_000;
  const stepped = new Date(utcMs);
  return { year: stepped.getUTCFullYear(), month: stepped.getUTCMonth() + 1, day: stepped.getUTCDate() };
}

/** Same reasoning as `addDays` — pure calendar-day-of-week arithmetic, unrelated to any real timezone/DST resolution. `WEEKDAY_ORDER[0]` is Monday; `Date#getUTCDay()` returns Sunday=0, hence the `(day + 6) % 7` rotation. */
function weekdayOf(date: CalendarDate): Weekday {
  const jsDay = new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
  return WEEKDAY_ORDER[(jsDay + 6) % 7];
}

/**
 * Resolves one wall-clock `{hour, minute}` reading on one specific
 * calendar date, applying the Phase 7A-approved DST policies:
 * - `"exact"` → that instant.
 * - `"ambiguous"` (fall-back hour, read twice) → the **earlier**
 *   candidate (`resolveWallTime`'s own `candidates` array is sorted
 *   ascending by instant) — an occurrence fires once, never twice, never
 *   "an hour late."
 * - `"nonexistent"` (spring-forward gap) → `transitionInstant` itself —
 *   the exact moment the clocks jump forward is precisely the first
 *   instant `skippedTo`'s wall-clock reading is showing, so firing there
 *   *is* "use the existing skippedTo/next-valid resolution."
 * - `"invalid"` → `null`, defensively (a validated definition should
 *   never produce this; this only guards a stored `"once"` date so old
 *   it now falls outside `resolveWallTime`'s supported year range).
 *
 * Exported (Human-test fix, Round 1) so `presentation.ts` can resolve the
 * same instant for a `once` item's management-row display fallback when
 * `getNextOccurrence` correctly reports no *future* occurrence — reusing
 * this exact resolution rather than introducing a second one.
 */
export function resolveWallClockInstant(hour: number, minute: number, date: CalendarDate, timeZone: string): number | null {
  const resolution = resolveWallTime({ year: date.year, month: date.month, day: date.day, hour, minute }, timeZone);
  if (resolution.status === "exact") return resolution.instant;
  if (resolution.status === "ambiguous") return resolution.candidates[0].instant;
  if (resolution.status === "nonexistent") return resolution.transitionInstant;
  return null;
}

type Candidate = { instant: number };

function searchWallClockRule(
  rule: { hour: number; minute: number; days?: readonly Weekday[] },
  anchorDate: CalendarDate,
  timeZone: string,
  direction: 1 | -1,
  accept: (instant: number) => boolean,
): Candidate | null {
  const maxOffset = rule.days ? MAX_WEEKLY_SEARCH_DAYS : 1;
  for (let offset = 0; offset <= maxOffset; offset++) {
    const candidateDate = addDays(anchorDate, direction * offset);
    if (rule.days && !rule.days.includes(weekdayOf(candidateDate))) continue;
    const instant = resolveWallClockInstant(rule.hour, rule.minute, candidateDate, timeZone);
    if (instant !== null && accept(instant)) return { instant };
  }
  return null;
}

function resolveByRule(
  definition: ScheduledItemDefinition,
  referenceInstant: number,
  timeZone: string,
  direction: 1 | -1,
  accept: (instant: number) => boolean,
): Candidate | null {
  const rule: RecurrenceRule = definition.recurrence;

  if (rule.type === "relative") {
    return accept(rule.targetInstant) ? { instant: rule.targetInstant } : null;
  }

  if (rule.type === "once") {
    const instant = resolveWallClockInstant(rule.hour, rule.minute, rule.date, timeZone);
    return instant !== null && accept(instant) ? { instant } : null;
  }

  const anchorDate = currentWallTimeParts(timeZone, referenceInstant);
  const anchor: CalendarDate = { year: anchorDate.year, month: anchorDate.month, day: anchorDate.day };

  if (rule.type === "daily") {
    return searchWallClockRule({ hour: rule.hour, minute: rule.minute }, anchor, timeZone, direction, accept);
  }

  // "weekly" — covers both "weekdays" (Mon-Fri) and "selected days" presets.
  return searchWallClockRule({ hour: rule.hour, minute: rule.minute, days: rule.days }, anchor, timeZone, direction, accept);
}

/** `scheduleEffectiveFrom ?? createdAt` — see the module comment's "Edit-existence boundary" section. The one place this composition happens, so both search directions can never disagree about it. */
function scheduleFloor(definition: ScheduledItemDefinition): number {
  return definition.scheduleEffectiveFrom ?? definition.createdAt;
}

/**
 * The next occurrence strictly after `afterInstant`, and never earlier
 * than `scheduleFloor(definition)` (see the module comment). For
 * `"once"`: the single stored occurrence *only if* it's still in the
 * future — a one-time item whose resolved time has already passed never
 * "rolls into tomorrow"; it simply has no next occurrence (it becomes
 * `due-resolution.ts`'s concern instead, via
 * `getMostRecentOccurrenceAtOrBefore`, not this function).
 */
export function getNextOccurrence(definition: ScheduledItemDefinition, afterInstant: number, timeZone: string): OccurrenceResult {
  const floor = scheduleFloor(definition);
  const found = resolveByRule(definition, afterInstant, timeZone, 1, (instant) => instant > afterInstant && instant >= floor);
  if (found === null) return { status: "none" };
  return { status: "occurrence", instant: found.instant, key: occurrenceKey(definition.id, found.instant) };
}

/**
 * The single most recent occurrence at or before `referenceInstant`, and
 * never earlier than `scheduleFloor(definition)` — the only function
 * `due-resolution.ts` needs, and specifically what keeps a long-enabled
 * recurring alarm from ever requiring an unbounded backward scan: bounded
 * to at most 8 candidate calendar dates, regardless of how long the
 * definition has existed. The floor is what additionally guarantees a
 * *newly*-created or *newly*-edited definition can never resolve an
 * occurrence that predates its own existence (or, after an edit, its
 * current recurrence rule), no matter how far back the underlying
 * recurrence rule would otherwise mathematically extend.
 */
export function getMostRecentOccurrenceAtOrBefore(
  definition: ScheduledItemDefinition,
  referenceInstant: number,
  timeZone: string,
): OccurrenceResult {
  const floor = scheduleFloor(definition);
  const found = resolveByRule(
    definition,
    referenceInstant,
    timeZone,
    -1,
    (instant) => instant <= referenceInstant && instant >= floor,
  );
  if (found === null) return { status: "none" };
  return { status: "occurrence", instant: found.instant, key: occurrenceKey(definition.id, found.instant) };
}

// --- Creation ------------------------------------------------------------

export type CreateScheduledItemInput = {
  id: string;
  kind: ScheduledItemKind;
  /** Raw, un-trimmed — `createScheduledItem` applies `normalizeLabel` itself. */
  label: string;
  recurrence: RecurrenceRule;
  /** Defaults to `true` — a newly created item starts active unless the caller says otherwise. */
  enabled?: boolean;
  soundId?: CompletionSoundId;
  ringDuration?: RingDurationId;
  /** Defaults to `false`. */
  notify?: boolean;
};

export type CreateScheduledItemResult =
  | { ok: true; definition: ScheduledItemDefinition }
  | { ok: false; reason: "empty-label" | "invalid-recurrence" | "occurrence-before-creation" };

/**
 * The sanctioned way to construct a brand-new `ScheduledItemDefinition` —
 * takes raw user input plus the current instant/device zone, returns a
 * canonical, valid definition with `createdAt` correctly baked in and
 * `lastHandledOccurrenceKey` always `null`. A future UI caller needs to
 * know nothing about the creation-boundary mechanism at all (in
 * particular, never "pre-seed `lastHandledOccurrenceKey` with the
 * previous occurrence" — the `createdAt` floor on the two functions above
 * makes that unnecessary).
 *
 * Validates two things beyond `isValidRecurrenceRule`'s structural check:
 * a Reminder's label must be non-empty after trimming (`normalizeLabel`),
 * and — deliberately only for `"once"`/`"relative"`, the two *single*-
 * occurrence recurrence types — the resolved occurrence must not already
 * be strictly before `createdAt`. This is a UX-oriented rejection, not
 * the thing that actually enforces the guarantee (the intrinsic floor in
 * `getNextOccurrence`/`getMostRecentOccurrenceAtOrBefore` does that
 * unconditionally, for every recurrence type, even if this validation
 * were somehow bypassed) — its purpose is to give a legitimate creation
 * flow an immediate, actionable reason instead of silently accepting an
 * item that could otherwise sit in storage forever, structurally unable
 * to ever become due. `"daily"`/`"weekly"` rules have no single fixed
 * occurrence to check against `createdAt` at creation time — the floor
 * alone is sufficient and correct for them (their very next occurrence is
 * always in the future relative to `createdAt`, by construction).
 *
 * This is entirely separate from **persistence loading**
 * (`persistence.ts`'s `resolveStoredScheduledItems`), which must — and
 * does — remain tolerant of a legitimately-persisted historical
 * `"once"`/`"relative"` item whose occurrence has since naturally moved
 * into the past; that item's `createdAt` was, by construction, at or
 * before its own occurrence when it was *originally* created, so the
 * floor above never excludes it, and it correctly resolves as Missed
 * (once) rather than being silently unloadable.
 */
/**
 * Shared by `createScheduledItem` and `updateScheduledItem`: for
 * `"once"`/`"relative"` rules only (the two single-occurrence types), the
 * resolved occurrence must not fall strictly before `referenceInstant` —
 * `createdAt` at creation time, the edit instant at edit time. Returns
 * `null` on success (nothing to reject), or the exact failure reason.
 * `"daily"`/`"weekly"` never fail this check — they have no single fixed
 * occurrence to compare, and the intrinsic `scheduleFloor` guarantees
 * already cover them (see the module comment).
 */
function validateOccurrenceNotBeforeReference(
  recurrence: RecurrenceRule,
  referenceInstant: number,
  timeZone: string,
): "invalid-recurrence" | "occurrence-before-creation" | null {
  if (recurrence.type === "relative") {
    return recurrence.targetInstant < referenceInstant ? "occurrence-before-creation" : null;
  }
  if (recurrence.type === "once") {
    const instant = resolveWallClockInstant(recurrence.hour, recurrence.minute, recurrence.date, timeZone);
    if (instant === null) return "invalid-recurrence";
    return instant < referenceInstant ? "occurrence-before-creation" : null;
  }
  return null;
}

export function createScheduledItem(input: CreateScheduledItemInput, createdAt: number, timeZone: string): CreateScheduledItemResult {
  const normalized = normalizeLabel(input.kind, input.label);
  if (!normalized.ok) return { ok: false, reason: "empty-label" };

  if (!isValidRecurrenceRule(input.recurrence)) return { ok: false, reason: "invalid-recurrence" };

  const occurrenceIssue = validateOccurrenceNotBeforeReference(input.recurrence, createdAt, timeZone);
  if (occurrenceIssue !== null) return { ok: false, reason: occurrenceIssue };

  return {
    ok: true,
    definition: {
      id: input.id,
      kind: input.kind,
      label: normalized.label,
      recurrence: input.recurrence,
      enabled: input.enabled ?? true,
      soundId: input.soundId,
      ringDuration: input.ringDuration,
      notify: input.notify ?? false,
      createdAt,
      scheduleEffectiveFrom: null,
      lastHandledOccurrenceKey: null,
    },
  };
}

// --- Editing (Phase 7C1) --------------------------------------------------

export type UpdateScheduledItemInput = {
  /** Raw, un-trimmed. */
  label: string;
  recurrence: RecurrenceRule;
  soundId?: CompletionSoundId;
  ringDuration?: RingDurationId;
  notify?: boolean;
};

export type UpdateScheduledItemResult =
  | { ok: true; definition: ScheduledItemDefinition }
  | { ok: false; reason: "empty-label" | "invalid-recurrence" | "occurrence-before-creation" };

/**
 * The sanctioned way to edit an existing `ScheduledItemDefinition` —
 * owns the edit-time domain correctness the same way `createScheduledItem`
 * owns creation-time correctness. `id`, `createdAt`, `enabled`, and
 * `lastHandledOccurrenceKey` are always preserved unchanged (edit is not
 * delete-and-recreate, and is deliberately *not* the way to enable/
 * disable — that stays `setEnabled`'s job).
 *
 * **The edit-boundary fix:** if — and only if — `input.recurrence` is
 * structurally different from `existing.recurrence` (via
 * `recurrenceRulesEqual`), `scheduleEffectiveFrom` is set to `editedAt`.
 * Editing only the label/sound/ring-duration/notify leaves
 * `scheduleEffectiveFrom` untouched, since those fields can never newly
 * describe an occurrence the definition wasn't already scheduled for —
 * only a recurrence change can do that. This is what stops "edit a daily
 * alarm from 07:30 to 09:00 at 09:15" from immediately surfacing 09:00
 * today as Missed: the new floor (09:15) excludes it, and the *next*
 * relevant occurrence becomes tomorrow's 09:00, exactly as a prospective
 * edit should behave. `createdAt` itself is never touched — it remains
 * the original creation instant, not "last edited."
 *
 * Applies the identical `"once"`/`"relative"` occurrence-before-reference
 * check `createScheduledItem` uses, with `editedAt` as the reference
 * instant instead of `createdAt` — an edit that would describe an
 * already-past one-time/relative occurrence is rejected the same way a
 * dead-on-arrival creation would be.
 */
export function updateScheduledItem(
  existing: ScheduledItemDefinition,
  input: UpdateScheduledItemInput,
  editedAt: number,
  timeZone: string,
): UpdateScheduledItemResult {
  const normalized = normalizeLabel(existing.kind, input.label);
  if (!normalized.ok) return { ok: false, reason: "empty-label" };

  if (!isValidRecurrenceRule(input.recurrence)) return { ok: false, reason: "invalid-recurrence" };

  const occurrenceIssue = validateOccurrenceNotBeforeReference(input.recurrence, editedAt, timeZone);
  if (occurrenceIssue !== null) return { ok: false, reason: occurrenceIssue };

  const recurrenceChanged = !recurrenceRulesEqual(existing.recurrence, input.recurrence);

  return {
    ok: true,
    definition: {
      ...existing,
      label: normalized.label,
      recurrence: input.recurrence,
      soundId: input.soundId,
      ringDuration: input.ringDuration,
      notify: input.notify ?? existing.notify,
      scheduleEffectiveFrom: recurrenceChanged ? editedAt : existing.scheduleEffectiveFrom,
    },
  };
}
