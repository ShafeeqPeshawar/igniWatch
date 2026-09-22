"use client";

import { DEFAULT_ANALOG_FACE, resolveStoredAnalogFace, type AnalogFace } from "@/lib/analog/analog-preferences";
import { createPersistedPreferenceStore } from "./persisted-preference-store";

export const STOPWATCH_ANALOG_FACE_STORAGE_KEY = "igniwatch-stopwatch-analog-face";

/**
 * The Stopwatch's own analog face preference — independent from World
 * Clock's (`use-world-clock-analog-face.ts`), per the approved Phase 6E1
 * product decision: a user may run Classic on the Stopwatch and Minimal on
 * World Clock simultaneously, and changing one must never affect the
 * other. Independent by construction, not convention: this module creates
 * its own `createPersistedPreferenceStore` closure, with its own storage
 * key and its own in-memory cache, sharing no state with any other store.
 *
 * Not yet wired to any visual component in Phase 6E2 — Precision remains
 * the only face `PrecisionAnalogStopwatch` ever renders, regardless of
 * this preference's value. This hook exists so the preference is
 * persisted, hydration-safe, and testable ahead of the face-selector UI
 * and Minimal/Classic components that wire it up in a later phase.
 */
export const stopwatchAnalogFaceStore = createPersistedPreferenceStore<AnalogFace>(
  STOPWATCH_ANALOG_FACE_STORAGE_KEY,
  resolveStoredAnalogFace,
  DEFAULT_ANALOG_FACE,
);

export function useStopwatchAnalogFace() {
  const [face, setFace] = stopwatchAnalogFaceStore.useStoredValue();
  return { face, setFace };
}
