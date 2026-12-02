/**
 * The timer colour: one preference shared by Stopwatch, Countdown and
 * Pomodoro. It reuses the four curated analog accents (Ember, Precision
 * Blue, Emerald, Graphite) and their tokens rather than inventing a second
 * palette, so the Stopwatch's analog dial and its controls always agree.
 * Pure: no React, no storage access.
 */
import { DEFAULT_ANALOG_ACCENT, resolveStoredAnalogAccent, type AnalogAccent } from "@/lib/analog/analog-preferences";

export type TimerAccent = AnalogAccent;

export const DEFAULT_TIMER_ACCENT: TimerAccent = DEFAULT_ANALOG_ACCENT;

/**
 * A saved timer colour always wins. Before one exists, a colour saved with
 * the Stopwatch's former Analog "Accent" control carries over, so nobody's
 * existing analog choice is lost when that control became the shared
 * timer colour. Anything unrecognized falls back to Ember.
 */
export function resolveStoredTimerAccent(raw: string | null, legacyStopwatchAnalogAccent: string | null): TimerAccent {
  if (raw !== null) return resolveStoredAnalogAccent(raw);
  return resolveStoredAnalogAccent(legacyStopwatchAnalogAccent);
}
