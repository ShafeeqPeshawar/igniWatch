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
 * **No longer rendered or written.** The shared timer colour
 * (`use-timer-accent.ts`) replaced the Stopwatch's Analog-only Accent row
 * and now drives the dial's `data-analog-accent`. This key is still read
 * as the timer colour's fallback until one is saved, so an existing analog
 * choice carries over; it is kept (never rewritten or removed) so a
 * rollback finds it intact.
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
