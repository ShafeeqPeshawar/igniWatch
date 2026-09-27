"use client";

import { useId } from "react";
import type { DurationUnit } from "@/lib/scheduling/reminder-form";

type DurationInputProps = {
  value: number | null;
  unit: DurationUnit;
  onChangeValue: (value: number | null) => void;
  onChangeUnit: (unit: DurationUnit) => void;
  autoFocus?: boolean;
};

/**
 * Phase 7E.3 — the "In a duration" Reminder mode's compact `[number]
 * [minutes/hours]` control, matching `TimeInput`'s established visual
 * pattern (a bordered numeric field, a pill group for the second choice)
 * rather than inventing a new control shape. Never exposes the domain's
 * `targetInstant`/`relative` vocabulary — a plain positive integer plus a
 * unit, exactly what the user actually chose.
 */
export function DurationInput({ value, unit, onChangeValue, onChangeUnit, autoFocus }: DurationInputProps) {
  const idBase = useId();

  function handleChange(raw: number) {
    if (Number.isNaN(raw)) {
      onChangeValue(null);
      return;
    }
    onChangeValue(Math.max(1, Math.trunc(raw)));
  }

  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center rounded-lg border border-border bg-background px-3 py-2 shadow-sm transition-colors duration-150 focus-within:border-accent focus-within:ring-4 focus-within:ring-accent/15">
        <label htmlFor={`${idBase}-value`} className="sr-only">
          Duration
        </label>
        <input
          id={`${idBase}-value`}
          type="number"
          inputMode="numeric"
          min={1}
          value={value ?? ""}
          onChange={(event) => handleChange(event.target.valueAsNumber)}
          placeholder="--"
          autoFocus={autoFocus}
          className="w-14 bg-transparent text-right font-display text-xl tabular-nums text-foreground focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
      </div>
      <div role="group" aria-label="Duration unit" className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1">
        {(["minutes", "hours"] as const).map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => onChangeUnit(option)}
            aria-pressed={unit === option}
            className={`rounded-full px-3 py-1.5 text-xs font-medium capitalize transition-colors duration-150 ${
              unit === option ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
            }`}
          >
            {option}
          </button>
        ))}
      </div>
    </div>
  );
}
