"use client";

import { useId } from "react";
import type { HourFormat } from "@/lib/timezone/timezone-format";

type TimeInputProps = {
  hour: number | null;
  minute: number | null;
  hourFormat: HourFormat;
  onChangeHour: (hour: number | null) => void;
  onChangeMinute: (minute: number | null) => void;
  /** Focuses the hour field on mount — opt-in, defaults to `false`/unset, so the Converter's existing usage is unaffected. Used by the Alarm form (Phase 7C1) to make Time the dialog's initial focus, reinforcing it as the primary field. */
  autoFocus?: boolean;
};

type Period = "AM" | "PM";

function to12Hour(hour24: number): { hour12: number; period: Period } {
  const period: Period = hour24 < 12 ? "AM" : "PM";
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return { hour12, period };
}

function to24Hour(hour12: number, period: Period): number {
  const clamped = hour12 % 12;
  return period === "PM" ? clamped + 12 : clamped;
}

/**
 * Custom hour/minute fields, matching the tabular-numeral field treatment
 * already established by Countdown's DurationEditor and Pomodoro's
 * SessionPlanEditor — not a native `<input type="time">`. That choice is
 * deliberate: a native time input renders in the browser's own
 * locale/format, which this app cannot guarantee matches the user's
 * explicitly chosen 12/24-hour preference, and the "respect the selected
 * display preference" requirement is easiest to satisfy exactly by
 * building the display ourselves (see docs/UI-UX.md).
 *
 * Hour and minute share one bordered instrument (not two independent
 * boxes with a floating colon between them) — a single
 * `focus-within`-driven focus ring on the shared container, rather than
 * per-field borders, is what makes "01 : 30" read as one time rather than
 * two unrelated numbers next to punctuation.
 *
 * `hour`/`minute` are always the 24-hour domain values; `null` means the
 * field is genuinely empty (mid-edit), which the hook/parent uses to
 * decide whether input is "complete" — never coerced to 0.
 */
export function TimeInput({ hour, minute, hourFormat, onChangeHour, onChangeMinute, autoFocus }: TimeInputProps) {
  const idBase = useId();
  const is12Hour = hourFormat === "12";
  const display = hour === null ? null : to12Hour(hour);
  const displayHour = is12Hour ? (display?.hour12 ?? null) : hour;
  const period: Period = display?.period ?? "AM";

  function handleHourChange(value: number) {
    if (Number.isNaN(value)) {
      onChangeHour(null);
      return;
    }
    if (is12Hour) {
      const clamped = Math.min(12, Math.max(1, Math.trunc(value)));
      onChangeHour(to24Hour(clamped, period));
    } else {
      const clamped = Math.min(23, Math.max(0, Math.trunc(value)));
      onChangeHour(clamped);
    }
  }

  function handleMinuteChange(value: number) {
    if (Number.isNaN(value)) {
      onChangeMinute(null);
      return;
    }
    onChangeMinute(Math.min(59, Math.max(0, Math.trunc(value))));
  }

  function handlePeriodChange(next: Period) {
    if (hour === null) return;
    onChangeHour(to24Hour(to12Hour(hour).hour12, next));
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-lg border border-border bg-background px-3 py-2 shadow-sm transition-colors duration-150 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
        <label htmlFor={`${idBase}-hour`} className="sr-only">
          Hour
        </label>
        <input
          id={`${idBase}-hour`}
          type="number"
          inputMode="numeric"
          min={is12Hour ? 1 : 0}
          max={is12Hour ? 12 : 23}
          value={displayHour ?? ""}
          onChange={(event) => handleHourChange(event.target.valueAsNumber)}
          placeholder="--"
          autoFocus={autoFocus}
          className="w-9 bg-transparent text-right font-display text-xl tabular-nums text-foreground focus:outline-none [appearance:textfield] sm:w-10 sm:text-2xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span aria-hidden="true" className="px-0.5 font-display text-xl text-foreground-muted sm:text-2xl">
          :
        </span>
        <label htmlFor={`${idBase}-minute`} className="sr-only">
          Minute
        </label>
        <input
          id={`${idBase}-minute`}
          type="number"
          inputMode="numeric"
          min={0}
          max={59}
          value={minute ?? ""}
          onChange={(event) => handleMinuteChange(event.target.valueAsNumber)}
          placeholder="--"
          className="w-9 bg-transparent text-left font-display text-xl tabular-nums text-foreground focus:outline-none [appearance:textfield] sm:w-10 sm:text-2xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      </div>

      {is12Hour && (
        <div
          role="group"
          aria-label="AM or PM"
          className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1"
        >
          {(["AM", "PM"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => handlePeriodChange(option)}
              disabled={hour === null}
              aria-pressed={period === option}
              className={`rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors duration-150 disabled:opacity-50 ${
                period === option ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
