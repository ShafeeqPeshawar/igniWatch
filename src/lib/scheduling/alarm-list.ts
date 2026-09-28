/**
 * Pure list-mutation operations for the Phase 7C1 Alarm UI — the same
 * role `lib/timezone/saved-location.ts` plays for World Clock's saved
 * locations: every actual decision (is this valid, does this change the
 * schedule boundary) is delegated to `occurrence.ts`/`scheduled-item.ts`,
 * never reimplemented here. Nothing in this file reads `Date.now()`,
 * `crypto`, or any browser global — `createdAt`/`editedAt`/`timeZone`
 * are always explicit caller-supplied inputs, and `id` is always
 * caller-supplied too (the future `use-alarms.ts` hook generates it,
 * exactly like `generateLocationId` does for World Clock).
 */

import {
  createScheduledItem,
  getMostRecentOccurrenceAtOrBefore,
  getNextOccurrence,
  updateScheduledItem,
  type CreateScheduledItemInput,
  type UpdateScheduledItemInput,
} from "./occurrence";
import { resolveItemOccurrence } from "./due-resolution";
import { acknowledgeOccurrence, setEnabled, type ScheduledItemDefinition } from "./scheduled-item";

/** Mirrors `createScheduledItem`'s own failure reasons exactly — kept as a literal union here rather than derived via a conditional type, for readability. */
export type AddAlarmResult =
  | { ok: true; list: ScheduledItemDefinition[] }
  | { ok: false; reason: "empty-label" | "invalid-recurrence" | "occurrence-before-creation" };

/** Validates and appends via `createScheduledItem` — never constructs a `ScheduledItemDefinition` by hand. */
export function addAlarmToList(
  list: readonly ScheduledItemDefinition[],
  input: CreateScheduledItemInput,
  createdAt: number,
  timeZone: string,
): AddAlarmResult {
  const result = createScheduledItem(input, createdAt, timeZone);
  if (!result.ok) return result;
  return { ok: true, list: [...list, result.definition] };
}

export type UpdateAlarmInListResult =
  | { ok: true; list: ScheduledItemDefinition[] }
  | { ok: false; reason: "empty-label" | "invalid-recurrence" | "occurrence-before-creation" | "not-found" };

/** Validates and replaces the matching item via `updateScheduledItem` — the list is otherwise untouched, including the position of the edited item. */
export function updateAlarmInList(
  list: readonly ScheduledItemDefinition[],
  id: string,
  input: UpdateScheduledItemInput,
  editedAt: number,
  timeZone: string,
): UpdateAlarmInListResult {
  const existing = list.find((item) => item.id === id);
  if (!existing) return { ok: false, reason: "not-found" };

  const result = updateScheduledItem(existing, input, editedAt, timeZone);
  if (!result.ok) return result;

  return { ok: true, list: list.map((item) => (item.id === id ? result.definition : item)) };
}

/** No-op if `id` isn't found — deletion is idempotent, not an error. */
export function removeAlarmFromList(list: readonly ScheduledItemDefinition[], id: string): ScheduledItemDefinition[] {
  return list.filter((item) => item.id !== id);
}

/** Thin wrapper around `setEnabled`, applied to the one matching item — `createdAt`/`lastHandledOccurrenceKey`/`scheduleEffectiveFrom` are untouched, by `setEnabled`'s own existing, approved contract. */
export function setAlarmEnabledInList(list: readonly ScheduledItemDefinition[], id: string, enabled: boolean): ScheduledItemDefinition[] {
  return list.map((item) => (item.id === id ? setEnabled(item, enabled) : item));
}

/**
 * Thin wrapper around `acknowledgeOccurrence` (Phase 7C2.2), applied to
 * the one matching item — changes only `lastHandledOccurrenceKey`, by
 * that primitive's own existing, approved contract. A no-op (returns a
 * list with identical contents) if `id` isn't found — the same
 * idempotent-on-missing-id shape `setAlarmEnabledInList` already has,
 * covering the "definition was deleted while its occurrence was active"
 * case: dismissing a deleted alarm's occurrence must still succeed for
 * the ringing coordinator even though there's nothing left to persist.
 */
export function acknowledgeOccurrenceInList(
  list: readonly ScheduledItemDefinition[],
  id: string,
  occurrenceKey: string,
): ScheduledItemDefinition[] {
  return list.map((item) => (item.id === id ? acknowledgeOccurrence(item, occurrenceKey) : item));
}

/**
 * Acknowledges several occurrences in one pure pass (Phase 7C2.4 Dismiss
 * All bug fix). Each target is applied via `acknowledgeOccurrenceInList`
 * against the *result of the previous* target, never against the original
 * `list` independently — this is the one property that matters: applying
 * targets independently against the same starting list and keeping only
 * the last result (which is what a loop of separate `commitAlarms` calls
 * effectively does, since each call's closure captured the *same*
 * pre-loop snapshot) silently discards every acknowledgement but the last.
 * See `useAlarms.acknowledgeOccurrences` for why a batch primitive was
 * needed here rather than calling the single-target hook method in a loop.
 */
export function acknowledgeOccurrencesInList(
  list: readonly ScheduledItemDefinition[],
  targets: ReadonlyArray<{ readonly id: string; readonly occurrenceKey: string }>,
): ScheduledItemDefinition[] {
  return targets.reduce<ScheduledItemDefinition[]>(
    (acc, target) => acknowledgeOccurrenceInList(acc, target.id, target.occurrenceKey),
    [...list],
  );
}

export type EarliestUpcomingAlarm = { definition: ScheduledItemDefinition; instant: number };

/**
 * The single nearest upcoming occurrence across every *enabled*
 * definition in the list — the Alarm page's "next alarm" hero data
 * source. Disabled definitions are skipped entirely (their next
 * occurrence, if any, is never a real upcoming alarm). `null` when no
 * enabled definition has any future occurrence at all (including an
 * empty list) — the empty-state condition.
 */
export function findEarliestUpcomingAlarm(
  list: readonly ScheduledItemDefinition[],
  now: number,
  timeZone: string,
): EarliestUpcomingAlarm | null {
  let earliest: EarliestUpcomingAlarm | null = null;

  for (const definition of list) {
    if (!definition.enabled) continue;
    const result = getNextOccurrence(definition, now - 1, timeZone);
    if (result.status !== "occurrence") continue;
    if (earliest === null || result.instant < earliest.instant) {
      earliest = { definition, instant: result.instant };
    }
  }

  return earliest;
}

/**
 * Phase 7E.3 — a deterministic, next-occurrence-ascending sort, added for
 * the new Reminder list (Alarm's own list remains unsorted/insertion-order,
 * unmodified this phase — this function is additive, never applied to
 * Alarm's existing rendering). Items with no resolvable next occurrence
 * (disabled, or an already-passed `once`/`relative` with nothing left to
 * schedule) sort to the end, in their original relative order — a plain
 * stable sort via `Array.prototype.toSorted`-equivalent semantics (a
 * fresh array is always returned; the input is never mutated), with no
 * special-casing beyond "has a next occurrence" vs. "doesn't."
 */
export function sortByNextOccurrenceAscending(
  list: readonly ScheduledItemDefinition[],
  now: number,
  timeZone: string,
): ScheduledItemDefinition[] {
  const withInstant = list.map((definition, index) => {
    const result = definition.enabled ? getNextOccurrence(definition, now - 1, timeZone) : { status: "none" as const };
    const instant = result.status === "occurrence" ? result.instant : null;
    return { definition, instant, index };
  });

  withInstant.sort((a, b) => {
    if (a.instant === null && b.instant === null) return a.index - b.index;
    if (a.instant === null) return 1;
    if (b.instant === null) return -1;
    if (a.instant !== b.instant) return a.instant - b.instant;
    return a.index - b.index;
  });

  return withInstant.map((entry) => entry.definition);
}

type ReminderUrgencyBucket = "active" | "overdue" | "future" | "disabled";

const REMINDER_URGENCY_BUCKET_ORDER: Record<ReminderUrgencyBucket, number> = {
  active: 0,
  overdue: 1,
  future: 2,
  disabled: 3,
};

/**
 * Phase 7E.4 — the bucket a Reminder belongs to for urgency-ordered
 * sorting, built entirely from the existing `resolveItemOccurrence`
 * (`due-resolution.ts`, already kind-agnostic and reused unmodified —
 * no second scheduler/overdue classifier). "Active" means the occurrence
 * key is currently active in the authoritative runtime (via the caller-
 * supplied, read-only `activeOccurrenceKeys` — the same Phase 7D.1
 * projection `AlarmRow`/`ReminderRow` already consume), OR the resolver
 * itself already says `"due"` (within grace, same-tick as the runtime's
 * own reconciliation) — this mirrors the exact "active beats overdue"
 * invariant `resolveMissedOccurrenceForDisplay` already implements for
 * row-level Missed/Overdue suppression, just also feeding sort order.
 * "Overdue" is the resolver's own `"missed"` status once it's confirmed
 * not still active. Disabled items always sort last, exactly like
 * `sortByNextOccurrenceAscending`'s own precedent.
 */
function resolveReminderUrgencyBucket(
  definition: ScheduledItemDefinition,
  now: number,
  timeZone: string,
  activeOccurrenceKeys: ReadonlySet<string>,
): { bucket: ReminderUrgencyBucket; instant: number | null } {
  if (!definition.enabled) return { bucket: "disabled", instant: null };

  const resolution = resolveItemOccurrence(definition, now, timeZone);
  const isActive = resolution.status !== "none" && (resolution.status === "due" || activeOccurrenceKeys.has(resolution.occurrenceKey));
  if (isActive) return { bucket: "active", instant: resolution.occurrenceInstant };
  if (resolution.status === "missed") return { bucket: "overdue", instant: resolution.occurrenceInstant };

  const next = getNextOccurrence(definition, now - 1, timeZone);
  return { bucket: "future", instant: next.status === "occurrence" ? next.instant : null };
}

/**
 * Phase 7E.4 — the Reminder list's actual sort: active due Reminders
 * first, then inactive Overdue ones, then enabled future Reminders by
 * next-occurrence ascending, then disabled Reminders last. A new,
 * additive, Reminder-specific function (`sortByNextOccurrenceAscending`
 * above stays exactly as it was, unmodified, still exported/tested) —
 * this operates purely on the existing shared `resolveItemOccurrence`/
 * `getNextOccurrence` and the caller-supplied active-occurrence-key
 * projection, never a new timer, store, or scheduler. Never applied to
 * `AlarmList`, which remains unsorted/insertion-order, untouched.
 */
export function sortRemindersByUrgency(
  list: readonly ScheduledItemDefinition[],
  now: number,
  timeZone: string,
  activeOccurrenceKeys: ReadonlySet<string>,
): ScheduledItemDefinition[] {
  const withBucket = list.map((definition, index) => ({
    definition,
    index,
    ...resolveReminderUrgencyBucket(definition, now, timeZone, activeOccurrenceKeys),
  }));

  withBucket.sort((a, b) => {
    if (a.bucket !== b.bucket) return REMINDER_URGENCY_BUCKET_ORDER[a.bucket] - REMINDER_URGENCY_BUCKET_ORDER[b.bucket];
    if (a.instant === null && b.instant === null) return a.index - b.index;
    if (a.instant === null) return 1;
    if (b.instant === null) return -1;
    if (a.instant !== b.instant) return a.instant - b.instant;
    return a.index - b.index;
  });

  return withBucket.map((entry) => entry.definition);
}

/**
 * Phase 7E.4 §O — a completed one-off Reminder (its single `once`/
 * `relative` occurrence has already been acknowledged via Done) should no
 * longer appear as an actionable Reminder; there is no Reminder history
 * in MVP to move it to. This is a presentation-only filter, never a
 * persistence mutation — the definition itself is untouched, and this
 * function reads only already-existing fields/functions
 * (`lastHandledOccurrenceKey`, `getMostRecentOccurrenceAtOrBefore`,
 * `getNextOccurrence`), the same ones `resolveItemOccurrence` itself is
 * built on. Deliberately scoped to `once`/`relative` only — the only two
 * recurrence shapes the Reminder creation/edit UI ever produces; a
 * `daily`/`weekly` Reminder (unreachable via this UI, but generically
 * legal in the shared domain) is never considered "completed," since it
 * always has a next occurrence to look forward to. This is explicitly
 * NOT applied to Alarm — a completed one-time Alarm keeps its existing,
 * already-established, unmodified behavior of remaining visible.
 */
export function isReminderCompleted(definition: ScheduledItemDefinition, now: number, timeZone: string): boolean {
  if (definition.recurrence.type !== "once" && definition.recurrence.type !== "relative") return false;
  if (definition.lastHandledOccurrenceKey === null) return false;

  const next = getNextOccurrence(definition, now - 1, timeZone);
  if (next.status === "occurrence") return false;

  const mostRecent = getMostRecentOccurrenceAtOrBefore(definition, now, timeZone);
  return mostRecent.status === "occurrence" && mostRecent.key === definition.lastHandledOccurrenceKey;
}
