/**
 * Persistence schema for the scheduling domain (Phase 7B) — same
 * discipline as `lib/timezone/saved-location.ts`: pure validate/
 * serialize functions with no `localStorage`/`crypto`/`Date` access of
 * their own (a future Phase 7C hook wires these to the actual browser
 * storage, exactly how `use-world-clock.ts` wires `resolveStoredLocations`
 * today). Untrusted, parsed JSON is never handed to the rest of the app
 * as-is — every value is validated/sanitized into canonical
 * `ScheduledItemDefinition`s here first.
 *
 * Unlike `saved-location.ts`, there is no `resolveInitialScheduledItems`
 * wrapper: World Clock seeds example locations on a genuine first visit
 * (`raw === null`), but auto-creating example alarms/reminders nobody
 * asked for would be a surprising, unwanted side effect, not a
 * convenience — so "never stored" and "intentionally empty" both
 * correctly resolve to `[]` through the same function,
 * `resolveStoredScheduledItems`, with no special-casing needed. This is
 * a deliberate deviation from the `saved-location.ts` template, not an
 * oversight.
 *
 * **Schema note (Phase 7B.1):** `createdAt` was added directly to the v1
 * schema during this pre-checkpoint hardening pass, not via a v1→v2
 * migration — Phase 7B has never been committed and this storage key has
 * never shipped to a real user, so there is no released v1 data to
 * migrate from. `SCHEDULED_ITEMS_SCHEMA_VERSION` remains `1`.
 * `resolveStoredDefinition` validates `createdAt` the same way every
 * other load-bearing field is validated: missing or non-finite drops
 * that one item, valid sibling items are unaffected.
 */

import { COMPLETION_SOUNDS, type CompletionSoundId } from "@/lib/audio/completion-sounds";
import { RING_DURATIONS, type RingDurationId } from "@/lib/audio/alarm-schedule";
import { isWeekday, normalizeLabel, normalizeWeekdays, isValidRecurrenceRule, type CalendarDate, type RecurrenceRule, type ScheduledItemDefinition } from "./scheduled-item";

export const SCHEDULED_ITEMS_STORAGE_KEY = "igniwatch-scheduled-items";
export const SCHEDULED_ITEMS_SCHEMA_VERSION = 1;

const VALID_SOUND_IDS = new Set<string>(COMPLETION_SOUNDS.map((sound) => sound.id));
const VALID_RING_DURATION_IDS = new Set<string>(RING_DURATIONS.map((duration) => duration.id));

/** `undefined` (not a default sound) for anything missing/invalid — an absent per-item override must fall back to whichever *global* preference applies, never silently become a specific sound here. */
function resolveStoredSoundOverride(raw: unknown): CompletionSoundId | undefined {
  return typeof raw === "string" && VALID_SOUND_IDS.has(raw) ? (raw as CompletionSoundId) : undefined;
}

function resolveStoredRingDurationOverride(raw: unknown): RingDurationId | undefined {
  return typeof raw === "string" && VALID_RING_DURATION_IDS.has(raw) ? (raw as RingDurationId) : undefined;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function resolveStoredCalendarDate(raw: unknown): CalendarDate | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Record<string, unknown>;
  if (!isFiniteNumber(candidate.year) || !isFiniteNumber(candidate.month) || !isFiniteNumber(candidate.day)) return null;
  return { year: candidate.year, month: candidate.month, day: candidate.day };
}

/**
 * Invalid/unrecognized entries within a `"weekly"` `days` array are
 * filtered out rather than rejecting the whole item outright (storage
 * could in principle have been hand-edited, or written by a future
 * version with additional weekday-like values) — the item itself is
 * only rejected if *no* recognizable weekday survives, since an empty
 * selected-day set is never valid.
 */
function resolveStoredRecurrenceRule(raw: unknown): RecurrenceRule | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Record<string, unknown>;

  if (candidate.type === "once") {
    const date = resolveStoredCalendarDate(candidate.date);
    if (date === null || !isFiniteNumber(candidate.hour) || !isFiniteNumber(candidate.minute)) return null;
    const rule: RecurrenceRule = { type: "once", date, hour: candidate.hour, minute: candidate.minute };
    return isValidRecurrenceRule(rule) ? rule : null;
  }

  if (candidate.type === "daily") {
    if (!isFiniteNumber(candidate.hour) || !isFiniteNumber(candidate.minute)) return null;
    const rule: RecurrenceRule = { type: "daily", hour: candidate.hour, minute: candidate.minute };
    return isValidRecurrenceRule(rule) ? rule : null;
  }

  if (candidate.type === "weekly") {
    if (!Array.isArray(candidate.days) || !isFiniteNumber(candidate.hour) || !isFiniteNumber(candidate.minute)) return null;
    const days = normalizeWeekdays(candidate.days.filter(isWeekday));
    if (days.length === 0) return null;
    const rule: RecurrenceRule = { type: "weekly", days, hour: candidate.hour, minute: candidate.minute };
    return isValidRecurrenceRule(rule) ? rule : null;
  }

  if (candidate.type === "relative") {
    if (!isFiniteNumber(candidate.targetInstant)) return null;
    const rule: RecurrenceRule = { type: "relative", targetInstant: candidate.targetInstant };
    return isValidRecurrenceRule(rule) ? rule : null;
  }

  return null; // unknown discriminator — safely dropped, never thrown
}

/**
 * A single malformed definition is dropped — the whole payload is never
 * rejected over one bad entry (a user-created list; preserving every
 * still-valid item is preferable to discarding all of them because one
 * is corrupt, per Phase 7B's own persistence policy). `id`/`kind`/a
 * kind-valid `label`/a structurally valid `recurrence`/a finite
 * `createdAt` are all load-bearing and cause the whole item to be
 * dropped if wrong; `enabled`/`notify` default to `false` for anything
 * other than the literal boolean `true` (the same single-branch-fallback
 * shape `resolveStoredWorkspaceState` already uses elsewhere in this
 * codebase); `soundId`/`ringDuration` fall back to `undefined`;
 * `lastHandledOccurrenceKey` falls back to `null`; `scheduleEffectiveFrom`
 * (Phase 7C1) falls back to `null` for anything other than a finite
 * number — none of these last five ever cause item rejection on their
 * own. A `null`/absent `scheduleEffectiveFrom` is the ordinary,
 * never-edited case, not a data-loss signal.
 *
 * `createdAt` is deliberately **not** cross-checked against `recurrence`
 * here (e.g. "is this once-item's occurrence before its own
 * `createdAt`?") — that check only applies to *new* items, at
 * `occurrence.ts`'s `createScheduledItem`; persistence loading must stay
 * tolerant of a legitimately-persisted historical item whose occurrence
 * has since naturally moved into the past, or a page refresh would make
 * a real Missed item silently vanish from storage.
 */
function resolveStoredDefinition(raw: unknown): ScheduledItemDefinition | null {
  if (typeof raw !== "object" || raw === null) return null;
  const candidate = raw as Record<string, unknown>;

  if (typeof candidate.id !== "string" || candidate.id.length === 0) return null;
  if (candidate.kind !== "alarm" && candidate.kind !== "reminder") return null;
  const kind = candidate.kind;
  if (!isFiniteNumber(candidate.createdAt)) return null;

  const rawLabel = typeof candidate.label === "string" ? candidate.label : "";
  const normalized = normalizeLabel(kind, rawLabel);
  if (!normalized.ok) return null;

  const recurrence = resolveStoredRecurrenceRule(candidate.recurrence);
  if (recurrence === null) return null;

  return {
    id: candidate.id,
    kind,
    label: normalized.label,
    recurrence,
    enabled: candidate.enabled === true,
    soundId: resolveStoredSoundOverride(candidate.soundId),
    ringDuration: resolveStoredRingDurationOverride(candidate.ringDuration),
    notify: candidate.notify === true,
    createdAt: candidate.createdAt,
    scheduleEffectiveFrom: isFiniteNumber(candidate.scheduleEffectiveFrom) ? candidate.scheduleEffectiveFrom : null,
    lastHandledOccurrenceKey: typeof candidate.lastHandledOccurrenceKey === "string" ? candidate.lastHandledOccurrenceKey : null,
  };
}

/**
 * Parses a persisted `{version, items}` payload defensively: invalid
 * JSON, a non-object payload, a version other than
 * `SCHEDULED_ITEMS_SCHEMA_VERSION` (only version 1 exists yet — this is
 * not a migration case today, just a safe-fallback guard for a future
 * version or hand-edited storage), or a non-array `items` all fall back
 * to `[]` rather than throwing. Individual malformed items are dropped
 * (see `resolveStoredDefinition`); duplicate `id`s keep the first
 * occurrence and drop the rest, deterministically.
 */
export function resolveStoredScheduledItems(raw: string | null): ScheduledItemDefinition[] {
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (typeof parsed !== "object" || parsed === null) return [];
  const payload = parsed as Record<string, unknown>;
  if (payload.version !== SCHEDULED_ITEMS_SCHEMA_VERSION) return [];
  if (!Array.isArray(payload.items)) return [];

  const result: ScheduledItemDefinition[] = [];
  const seenIds = new Set<string>();
  for (const item of payload.items) {
    const resolved = resolveStoredDefinition(item);
    if (resolved === null) continue;
    if (seenIds.has(resolved.id)) continue;
    seenIds.add(resolved.id);
    result.push(resolved);
  }
  return result;
}

export function serializeScheduledItems(items: readonly ScheduledItemDefinition[]): string {
  return JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items });
}
