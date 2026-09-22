"use client";

import { DEFAULT_ANALOG_FACE, resolveStoredAnalogFace, type AnalogFace } from "@/lib/analog/analog-preferences";
import { createPersistedPreferenceStore } from "./persisted-preference-store";

export const WORLD_CLOCK_ANALOG_FACE_STORAGE_KEY = "igniwatch-world-clock-analog-face";

/**
 * World Clock's own analog face preference — independent from the
 * Stopwatch's (`use-stopwatch-analog-face.ts`), per the approved Phase 6E1
 * product decision. See that module for the full reasoning; this store is
 * its exact sibling, with its own storage key and its own independent
 * `createPersistedPreferenceStore` closure.
 *
 * Not yet wired to any visual component in Phase 6E2 — Precision remains
 * the only face `PrecisionAnalogClock` ever renders, regardless of this
 * preference's value.
 */
export const worldClockAnalogFaceStore = createPersistedPreferenceStore<AnalogFace>(
  WORLD_CLOCK_ANALOG_FACE_STORAGE_KEY,
  resolveStoredAnalogFace,
  DEFAULT_ANALOG_FACE,
);

export function useWorldClockAnalogFace() {
  const [face, setFace] = worldClockAnalogFaceStore.useStoredValue();
  return { face, setFace };
}
