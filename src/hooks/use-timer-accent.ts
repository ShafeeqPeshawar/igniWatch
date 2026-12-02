"use client";

import { DEFAULT_TIMER_ACCENT, resolveStoredTimerAccent, type TimerAccent } from "@/lib/theme/timer-accent";
import { safeGetItem } from "@/lib/storage/local-storage";
import { STOPWATCH_ANALOG_ACCENT_STORAGE_KEY } from "./use-stopwatch-analog-accent";
import { createPersistedPreferenceStore } from "./persisted-preference-store";

export const TIMER_ACCENT_STORAGE_KEY = "igniwatch-timer-accent";

/**
 * The shared timer colour (Stopwatch, Countdown, Pomodoro). Same
 * hydration-safe store as every other saved preference: the server and the
 * first client render use Ember, the saved value appears right after
 * mount, and only an explicit selection writes. Reading never writes, so
 * the old `igniwatch-stopwatch-analog-accent` value is left exactly as it
 * was (it only seeds the colour until a timer colour is chosen).
 *
 * The resolved id goes on the tool section as `data-timer-accent`, which
 * globals.css maps to that colour for the section only. The live viewer
 * never reads this store, so a viewer's page keeps its own colours.
 */
export const timerAccentStore = createPersistedPreferenceStore<TimerAccent>(
  TIMER_ACCENT_STORAGE_KEY,
  (raw) => resolveStoredTimerAccent(raw, safeGetItem(STOPWATCH_ANALOG_ACCENT_STORAGE_KEY)),
  DEFAULT_TIMER_ACCENT,
);

export function useTimerAccent() {
  const [accent, setAccent] = timerAccentStore.useStoredValue();
  return { accent, setAccent };
}
