"use client";

import { DEFAULT_ANALOG_ACCENT, resolveStoredAnalogAccent, type AnalogAccent } from "@/lib/analog/analog-preferences";
import { createPersistedPreferenceStore } from "./persisted-preference-store";

export const WORLD_CLOCK_ANALOG_ACCENT_STORAGE_KEY = "igniwatch-world-clock-analog-accent";

/**
 * World Clock's own analog accent preference — independent from the
 * Stopwatch's (`use-stopwatch-analog-accent.ts`) and from World Clock's
 * own face preference (`use-world-clock-analog-face.ts`), per the approved
 * Phase 6E1 product decision: a user's World Clock accent choice must
 * never silently recolour the Stopwatch, and vice versa. See
 * `use-stopwatch-analog-accent.ts` for the full reasoning; this store is
 * its exact sibling, with its own storage key and its own independent
 * `createPersistedPreferenceStore` closure — deliberately not a shared
 * `igniwatch-analog-accent` key.
 *
 * Wired to World Clock's analog rendering as of Phase 6E5.4 — the
 * resolved value flows into a `data-analog-accent` attribute on the
 * smallest wrapper containing the analog instrument (see
 * `analog-local-clock.tsx`), which the Phase 6E5.2 CSS foundation
 * resolves to the corresponding colour, scoped to that subtree only.
 */
export const worldClockAnalogAccentStore = createPersistedPreferenceStore<AnalogAccent>(
  WORLD_CLOCK_ANALOG_ACCENT_STORAGE_KEY,
  resolveStoredAnalogAccent,
  DEFAULT_ANALOG_ACCENT,
);

export function useWorldClockAnalogAccent() {
  const [accent, setAccent] = worldClockAnalogAccentStore.useStoredValue();
  return { accent, setAccent };
}
