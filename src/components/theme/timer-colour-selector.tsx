"use client";

import { AnalogAccentSelector } from "@/components/analog/analog-accent-selector";
import type { TimerAccent } from "@/lib/theme/timer-accent";

/**
 * The compact "Colour" row shared by Stopwatch, Countdown and Pomodoro.
 * Reuses the approved four-swatch radiogroup (roving tabindex, arrow keys,
 * named options) rather than a second swatch control. On the Stopwatch it
 * replaces the Analog-only "Accent" row, so there is never a second control
 * for the same colour.
 *
 * `data-keyboard-shortcuts="off"`: while a swatch has focus, Space/Enter
 * belong to the swatch, not the timer's Space start/pause shortcut (same
 * opt-out the live-share panel uses).
 */
export function TimerColourSelector({ value, onChange }: { value: TimerAccent; onChange: (accent: TimerAccent) => void }) {
  return (
    <div data-keyboard-shortcuts="off" className="flex items-center gap-2">
      <span className="text-xs text-foreground-muted" aria-hidden="true">
        Colour
      </span>
      <AnalogAccentSelector value={value} onChange={onChange} ariaLabel="Timer colour" />
    </div>
  );
}
