"use client";

import { useId } from "react";

type DurationEditorProps = {
  durationMs: number;
  onChange: (ms: number) => void;
};

const MAX_HOURS = 23;

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

// The precise custom-duration entry: one unified capsule (shared border,
// surface, and shadow — the same "instrument cluster" language as the
// control buttons below it) containing three tabular-numeral fields
// separated by colons, rather than three independently-bordered form
// boxes. The fields themselves carry no border of their own; the capsule
// as a whole gets a subtle accent border while any field inside it has
// focus (`focus-within`), on top of each input's normal focus-visible
// outline — so it reads as one control being edited, not three. Presets
// (see DurationPresets) are just quick-fill shortcuts into this same
// underlying duration — there's one source of truth, not two mechanisms
// that could drift out of sync.
export function DurationEditor({ durationMs, onChange }: DurationEditorProps) {
  const totalSeconds = Math.round(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const idBase = useId();

  const update = (next: { hours?: number; minutes?: number; seconds?: number }) => {
    const nextHours = clamp(next.hours ?? hours, 0, MAX_HOURS);
    const nextMinutes = clamp(next.minutes ?? minutes, 0, 59);
    const nextSeconds = clamp(next.seconds ?? seconds, 0, 59);
    onChange((nextHours * 3600 + nextMinutes * 60 + nextSeconds) * 1000);
  };

  return (
    <div className="inline-flex items-center rounded-xl border border-border bg-surface px-1 shadow-sm transition-colors duration-150 focus-within:border-accent/50 sm:px-2">
      <DurationField
        id={`${idBase}-hours`}
        label="Hours"
        value={hours}
        max={MAX_HOURS}
        onChange={(value) => update({ hours: value })}
      />
      <span className="pb-5 font-display text-xl text-foreground-muted sm:text-2xl" aria-hidden="true">
        :
      </span>
      <DurationField
        id={`${idBase}-minutes`}
        label="Minutes"
        value={minutes}
        max={59}
        onChange={(value) => update({ minutes: value })}
      />
      <span className="pb-5 font-display text-xl text-foreground-muted sm:text-2xl" aria-hidden="true">
        :
      </span>
      <DurationField
        id={`${idBase}-seconds`}
        label="Seconds"
        value={seconds}
        max={59}
        onChange={(value) => update({ seconds: value })}
      />
    </div>
  );
}

type DurationFieldProps = {
  id: string;
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
};

function DurationField({ id, label, value, max, onChange }: DurationFieldProps) {
  return (
    <div className="flex flex-col items-center gap-1 px-3 py-3 sm:px-4">
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={0}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="w-11 rounded-sm bg-transparent text-center font-display text-2xl tabular-nums text-foreground [appearance:textfield] sm:w-14 sm:text-3xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <label htmlFor={id} className="text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
        {label}
      </label>
    </div>
  );
}
