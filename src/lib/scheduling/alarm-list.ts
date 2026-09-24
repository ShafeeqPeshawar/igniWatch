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
  getNextOccurrence,
  updateScheduledItem,
  type CreateScheduledItemInput,
  type UpdateScheduledItemInput,
} from "./occurrence";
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
