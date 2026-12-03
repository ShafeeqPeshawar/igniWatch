"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";
import {
  acknowledgeOccurrenceInList,
  acknowledgeOccurrencesInList,
  addAlarmToList,
  removeAlarmFromList,
  setAlarmEnabledInList,
  updateAlarmInList,
  type AddAlarmResult,
  type UpdateAlarmInListResult,
} from "@/lib/scheduling/alarm-list";
import { resolveStoredScheduledItems, serializeScheduledItems, SCHEDULED_ITEMS_STORAGE_KEY } from "@/lib/scheduling/persistence";
import type { CreateScheduledItemInput, UpdateScheduledItemInput } from "@/lib/scheduling/occurrence";
import type { ScheduledItemDefinition, ScheduledItemKind } from "@/lib/scheduling/scheduled-item";
import { resolveLocalTimeZone } from "@/lib/timezone/resolve-local-timezone";
import { resolveStoredHourFormat, type HourFormat } from "@/lib/timezone/timezone-format";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";
import { serverClockSnapshot, wallClockStore } from "@/lib/timing/clock-store";

/**
 * Reuses World Clock's *existing* shared 12/24-hour preference and
 * storage key exactly, per the Phase 7A-approved decision — never a
 * third, Alarm-specific copy (`use-time-zone-converter.ts` already
 * reused it a second time the same way). This is a genuinely new, small
 * `useSyncExternalStore` module store rather than importing anything
 * from `use-world-clock.ts` — that file is an approved, frozen World
 * Clock artifact (page-specific `locations`/`announcement` state
 * alongside it), not a shared preference module to import from; the
 * *value* is shared (same key, same `resolveStoredHourFormat`), the code
 * is a small, independent, equally hydration-safe reimplementation of
 * the same `useSyncExternalStore` pattern `use-world-clock.ts` itself
 * established for exactly this reason (Phase 6D4.1's hydration fix).
 */
const HOUR_FORMAT_STORAGE_KEY = "igniwatch-world-clock-hour-format";
const DEFAULT_HOUR_FORMAT: HourFormat = "24";

let cachedHourFormat: HourFormat | null = null;
const hourFormatListeners = new Set<() => void>();

function getHourFormatSnapshot(): HourFormat {
  if (cachedHourFormat === null) {
    cachedHourFormat = resolveStoredHourFormat(safeGetItem(HOUR_FORMAT_STORAGE_KEY));
  }
  return cachedHourFormat;
}

function getHourFormatServerSnapshot(): HourFormat {
  return DEFAULT_HOUR_FORMAT;
}

function subscribeHourFormat(listener: () => void): () => void {
  hourFormatListeners.add(listener);
  return () => hourFormatListeners.delete(listener);
}

function commitHourFormat(next: HourFormat): void {
  cachedHourFormat = next;
  safeSetItem(HOUR_FORMAT_STORAGE_KEY, next);
  hourFormatListeners.forEach((listener) => listener());
}

/**
 * The alarm list itself — same hydration-safe shape as World Clock's own
 * `locations` store (Phase 6D4.1): a deterministic, always-empty server
 * snapshot (no example alarms are ever seeded — see
 * `lib/scheduling/persistence.ts`'s own doc comment on why there is no
 * `resolveInitialScheduledItems`), the real stored value restored lazily
 * post-mount, and writes only ever happening from explicit mutations
 * (never an unconditional persist-on-every-render effect, which is what
 * made the pre-6D4.1 World Clock pattern a real data-loss risk).
 */
let cachedAlarms: ScheduledItemDefinition[] | null = null;
const alarmListeners = new Set<() => void>();

/** A fixed, referentially-stable empty array — `useSyncExternalStore` requires `getServerSnapshot` to return the exact same reference on every call; a fresh `[]` literal each call fails that requirement (see React's "should be cached to avoid an infinite loop" warning), exactly the reason `use-world-clock.ts`'s own `DEFAULT_LOCATIONS` is a module-level constant rather than an inline literal. */
const EMPTY_ALARMS: ScheduledItemDefinition[] = [];

function getAlarmsSnapshot(): ScheduledItemDefinition[] {
  if (cachedAlarms === null) {
    cachedAlarms = resolveStoredScheduledItems(safeGetItem(SCHEDULED_ITEMS_STORAGE_KEY));
  }
  return cachedAlarms;
}

function getAlarmsServerSnapshot(): ScheduledItemDefinition[] {
  return EMPTY_ALARMS;
}

function subscribeAlarms(listener: () => void): () => void {
  alarmListeners.add(listener);
  return () => alarmListeners.delete(listener);
}

function commitAlarms(next: ScheduledItemDefinition[]): void {
  cachedAlarms = next;
  safeSetItem(SCHEDULED_ITEMS_STORAGE_KEY, serializeScheduledItems(next));
  alarmListeners.forEach((listener) => listener());
}

function generateAlarmId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `alarm-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Phase 7E.3 — the `role="status"` announcements below were "Alarm
 * added"/"Alarm updated"/etc. unconditionally, written before Reminders
 * existed; left as-is, they would misannounce every Reminder action as an
 * Alarm one to screen reader users. `kind` is read from the definition
 * itself wherever the mutation's own input doesn't already carry it
 * (`undefined` — an id that no longer resolves — degrades to "Alarm",
 * matching every other missing-id fallback already in this file, and is
 * unreachable in practice since callers only ever act on an id from the
 * current list).
 */
function announcementKindLabel(kind: ScheduledItemKind | undefined): string {
  return kind === "reminder" ? "Reminder" : "Alarm";
}

/**
 * Owns Alarm management state — the persisted list, the shared hour
 * format, and the live (1Hz) wall-clock timestamp `AlarmList`'s
 * next-occurrence labels need. Delegates every real decision to the
 * pure, unit-tested functions in `lib/scheduling` — this hook is thin
 * composition, matching `use-world-clock.ts`'s own split. `createdAt`/
 * `editedAt` (`Date.now()`) and `timeZone` (`resolveLocalTimeZone()`,
 * read fresh, never cached, for the same reason World Clock's own Local
 * zone is never cached) are supplied here, at the application boundary
 * — `lib/scheduling` itself never reads either.
 *
 * `now` deliberately subscribes to the existing 1Hz `wallClockStore`,
 * not the 60Hz `sharedClockStore` the Stopwatch/Countdown use — a
 * "next occurrence" display needs at most whole-minute precision, the
 * same reasoning World Clock's own display already established.
 *
 * **Single alarm-definition source, verified (Phase 7C2.2):** `cachedAlarms`/
 * `alarmListeners`/`commitAlarms` above are module-level, not per-call
 * instance state — every call to `useAlarms()`, from `/alarms`'s own UI or
 * from `useAlarmRuntime` (the root-mounted ringing runtime), subscribes to
 * and mutates the exact same underlying store. There is no second,
 * divergent copy to keep in sync.
 *
 * **Phase 7C1 scope note:** this hook is management-UI state only — no
 * due/missed reconciliation, no ringing coordinator, no audio, no
 * Notification API. **Phase 7C2.2 adds exactly one thing to that:**
 * `acknowledgeOccurrence`, the persistence half of Dismiss — the ringing
 * runtime's own due-reconciliation and active-occurrence coordination
 * live entirely in `useAlarmRuntime`, not here.
 */
export function useAlarms() {
  const now = useSyncExternalStore(wallClockStore.subscribe, wallClockStore.getSnapshot, serverClockSnapshot);
  const localTimeZone = resolveLocalTimeZone();

  const alarms = useSyncExternalStore(subscribeAlarms, getAlarmsSnapshot, getAlarmsServerSnapshot);
  const hourFormat = useSyncExternalStore(subscribeHourFormat, getHourFormatSnapshot, getHourFormatServerSnapshot);
  const [announcement, setAnnouncement] = useState("");

  const addAlarm = useCallback(
    (input: Omit<CreateScheduledItemInput, "id">): AddAlarmResult => {
      const result = addAlarmToList(alarms, { ...input, id: generateAlarmId() }, Date.now(), localTimeZone);
      if (result.ok) {
        commitAlarms(result.list);
        setAnnouncement(`${announcementKindLabel(input.kind)} added`);
        // Owner analytics: a newly saved alarm only. Edits (updateAlarm) and reminders don't count.
        if (input.kind === "alarm") sendAnalyticsEvent({ tool: "alarms", kind: "action" });
      }
      return result;
    },
    [alarms, localTimeZone],
  );

  const updateAlarm = useCallback(
    (id: string, input: UpdateScheduledItemInput): UpdateAlarmInListResult => {
      const result = updateAlarmInList(alarms, id, input, Date.now(), localTimeZone);
      if (result.ok) {
        commitAlarms(result.list);
        setAnnouncement(`${announcementKindLabel(alarms.find((item) => item.id === id)?.kind)} updated`);
      }
      return result;
    },
    [alarms, localTimeZone],
  );

  const removeAlarm = useCallback(
    (id: string) => {
      const kind = alarms.find((item) => item.id === id)?.kind;
      commitAlarms(removeAlarmFromList(alarms, id));
      setAnnouncement(`${announcementKindLabel(kind)} deleted`);
    },
    [alarms],
  );

  const setAlarmEnabled = useCallback(
    (id: string, enabled: boolean) => {
      const kind = alarms.find((item) => item.id === id)?.kind;
      commitAlarms(setAlarmEnabledInList(alarms, id, enabled));
      setAnnouncement(`${announcementKindLabel(kind)} ${enabled ? "enabled" : "disabled"}`);
    },
    [alarms],
  );

  /**
   * Persists acknowledgement of one occurrence (Phase 7C2.2) — the sole
   * bridge between the ringing runtime's pure `dismissOccurrence`/
   * `dismissAll` planning and the real, persisted `lastHandledOccurrenceKey`.
   * A safe no-op if `id` no longer exists (its definition was deleted while
   * the occurrence was active) — `acknowledgeOccurrenceInList` already
   * degrades this way, matching `setAlarmEnabled`'s own missing-id
   * precedent. Deliberately produces no `announcement` — Dismiss isn't a
   * management-UI action the existing `role="status"` region is meant to
   * narrate, and no ringing UI exists yet to decide whether it should be.
   */
  const acknowledgeOccurrence = useCallback(
    (id: string, occurrenceKey: string) => {
      commitAlarms(acknowledgeOccurrenceInList(alarms, id, occurrenceKey));
    },
    [alarms],
  );

  /**
   * Batch counterpart to `acknowledgeOccurrence` (Phase 7C2.4 bug fix) —
   * acknowledges several occurrences with exactly one `commitAlarms` call,
   * computed via `acknowledgeOccurrencesInList`'s single correctly-threaded
   * pass over the current `alarms`. Exists specifically for Dismiss All:
   * calling the single-target `acknowledgeOccurrence` in a loop was the
   * actual bug — each call closed over the SAME pre-loop `alarms` snapshot
   * (an ordinary `useCallback([alarms])` closure, unchanged between
   * synchronous calls within one event handler), so only the *last* call's
   * `commitAlarms` write actually stuck, silently discarding every earlier
   * target's acknowledgement. A no-op for an empty `targets` array.
   */
  const acknowledgeOccurrences = useCallback(
    (targets: ReadonlyArray<{ readonly id: string; readonly occurrenceKey: string }>) => {
      if (targets.length === 0) return;
      commitAlarms(acknowledgeOccurrencesInList(alarms, targets));
    },
    [alarms],
  );

  const setHourFormat = useCallback((format: HourFormat) => {
    commitHourFormat(format);
  }, []);

  return {
    now,
    localTimeZone,
    alarms,
    hourFormat,
    setHourFormat,
    addAlarm,
    updateAlarm,
    removeAlarm,
    setAlarmEnabled,
    acknowledgeOccurrence,
    acknowledgeOccurrences,
    announcement,
  };
}
