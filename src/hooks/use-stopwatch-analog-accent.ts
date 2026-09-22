"use client";

import { DEFAULT_ANALOG_ACCENT, resolveStoredAnalogAccent, type AnalogAccent } from "@/lib/analog/analog-preferences";
import { createPersistedPreferenceStore } from "./persisted-preference-store";

export const STOPWATCH_ANALOG_ACCENT_STORAGE_KEY = "igniwatch-stopwatch-analog-accent";

/**
 * The Stopwatch's own analog accent preference — independent from World
 * Clock's (`use-world-clock-analog-accent.ts`) and from the Stopwatch's
 * own face preference (`use-stopwatch-analog-face.ts`), per the approved
 * Phase 6E1 product decision: accent is *also* independent per tool, not
 * shared across the app the way a single `--accent` site theme is. This
 * store's colour identifiers never touch `globals.css`'s sitewide
 * `accent`/`accent-solid` tokens, buttons, links, or focus rings — see
 * lib/analog/analog-preferences.ts.
 *
 * Wired to the Stopwatch's analog rendering as of Phase 6E5.3 — the
 * resolved value flows into a `data-analog-accent` attribute on the
 * smallest wrapper containing the analog instrument (see
 * `stopwatch-display.tsx`), which the Phase 6E5.2 CSS foundation resolves
 * to the corresponding colour, scoped to that subtree only.
 */
export const stopwatchAnalogAccentStore = createPersistedPreferenceStore<AnalogAccent>(
  STOPWATCH_ANALOG_ACCENT_STORAGE_KEY,
  resolveStoredAnalogAccent,
  DEFAULT_ANALOG_ACCENT,
);

export function useStopwatchAnalogAccent() {
  const [accent, setAccent] = stopwatchAnalogAccentStore.useStoredValue();
  return { accent, setAccent };
}
