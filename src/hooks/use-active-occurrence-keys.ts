"use client";

import { useSyncExternalStore } from "react";

/**
 * Phase 7D.1 fix — a small, read-only, module-level projection of the
 * authoritative alarm ringing runtime's `activeDue` occurrence keys.
 *
 * **Why this exists:** human review found the same occurrence could
 * simultaneously present as "Alarm ringing" (the global ringing surface)
 * and "Missed" (its `/alarms` row) once its age exceeded the 5-minute
 * grace window — `resolveItemOccurrence` (`due-resolution.ts`) is purely
 * time-relative and has no knowledge that the coordinator deliberately
 * keeps an already-activated occurrence in `activeDue` until explicit
 * Dismiss (an approved, unchanged Phase 7C2 invariant — the grace window
 * gates *activation*, never expires an *already-active* session). A
 * missed-alarm row must additionally know "is this occurrence already
 * active in the ringing runtime" to avoid presenting both states at once.
 *
 * **Why a module-level store, not a prop:** `AlarmRuntimeHost` (root
 * layout) and `AlarmsApp` (`/alarms` route content, rendered inside the
 * layout's `{children}`) are *siblings* in the component tree, not
 * ancestor/descendant — `AlarmRuntimeHost` sits beside `<main>{children}</main>`,
 * not above it (`src/app/layout.tsx`). There is no prop path from one to
 * the other. This module mirrors the exact pattern `use-alarms.ts`'s own
 * `cachedAlarms`/`alarmListeners`/`commitAlarms` already establishes for
 * solving precisely this class of problem in this codebase.
 *
 * **One-way, read-only, never a second source of truth:** `useAlarmRuntime`
 * (still called from exactly one place, `AlarmRuntimeHost`) remains the
 * sole owner/mutator of `RingingCoordinatorState`. This module only ever
 * *publishes* a derived projection of it — nothing here computes
 * scheduling, coordinator, or acknowledgement logic, and nothing here can
 * feed back into the runtime. `publishActiveOccurrenceKeys` is intended to
 * be called from exactly one place (`useAlarmRuntime`'s own effect); any
 * other caller would make this module a second, divergent source of truth.
 */

let activeOccurrenceKeysSnapshot: ReadonlySet<string> = new Set();
const activeOccurrenceKeysListeners = new Set<() => void>();

/** A fixed, referentially-stable empty set for the server/pre-hydration snapshot — `useSyncExternalStore` requires `getServerSnapshot` to return the exact same reference every call. Deterministic and correct: no alarm can be active before the client has ever ticked. */
const EMPTY_ACTIVE_OCCURRENCE_KEYS: ReadonlySet<string> = new Set();

function occurrenceKeySetsEqual(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  if (a.size !== b.size) return false;
  for (const key of a) {
    if (!b.has(key)) return false;
  }
  return true;
}

/**
 * Publishes a new active-occurrence-key snapshot — a no-op, notifying no
 * subscribers, if the *set of keys* is unchanged from the last publish
 * (membership only; order never matters, since this is a `Set`). This is
 * what prevents a routine 1Hz reconciliation tick, or an audio-ownership-
 * only transition, from spuriously re-rendering every `/alarms` row: only
 * a genuine activation or removal (Dismiss/Dismiss All) actually changes
 * membership and triggers a publish.
 */
export function publishActiveOccurrenceKeys(next: ReadonlySet<string>): void {
  if (occurrenceKeySetsEqual(activeOccurrenceKeysSnapshot, next)) return;
  activeOccurrenceKeysSnapshot = next;
  activeOccurrenceKeysListeners.forEach((listener) => listener());
}

/**
 * Exported alongside `getActiveOccurrenceKeysSnapshot` below specifically
 * so the store's own subscribe/publish/equality behavior is directly
 * unit-testable as plain functions — mirroring `use-alarm-audio-bridge.ts`'s
 * own established pattern of testing a module-level store's plain exports
 * rather than rendering the React hook that wraps it (this codebase has no
 * component-testing dependency, by deliberate, standing policy).
 */
export function subscribeToActiveOccurrenceKeys(listener: () => void): () => void {
  activeOccurrenceKeysListeners.add(listener);
  return () => activeOccurrenceKeysListeners.delete(listener);
}

export function getActiveOccurrenceKeysSnapshot(): ReadonlySet<string> {
  return activeOccurrenceKeysSnapshot;
}

function getServerSnapshot(): ReadonlySet<string> {
  return EMPTY_ACTIVE_OCCURRENCE_KEYS;
}

/**
 * The read-only consumer hook — `/alarms`'s presentation layer calls this,
 * never `useAlarmRuntime()` itself, so there is never a second coordinator
 * or reconciliation loop. Hydration-safe: the deterministic empty server
 * snapshot matches "no occurrence can be active before the client has
 * ticked," so there is nothing for the client's first real snapshot to
 * mismatch against.
 */
export function useActiveOccurrenceKeys(): ReadonlySet<string> {
  return useSyncExternalStore(subscribeToActiveOccurrenceKeys, getActiveOccurrenceKeysSnapshot, getServerSnapshot);
}
