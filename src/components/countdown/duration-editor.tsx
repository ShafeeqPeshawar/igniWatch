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

// The precise custom-duration entry: three separately outlined, directly
// editable number fields (Hours, Minutes, Seconds), each with a visible
// label above it, and a hint underneath. Earlier versions put borderless
// fields inside one capsule, which didn't read as editable; each field
// now has its own border, surface and accent focus ring so it is clearly
// something to type into.
//
// `type="number"` + `inputMode="numeric"` + `pattern="[0-9]*"` opens the
// numeric keypad on phones (iOS and Android). Focusing a field selects its
// value, so typing replaces it. Validation is unchanged: each value is
// truncated and clamped (hours 0-23, minutes and seconds 0-59) and empty
// counts as 0. Presets (see DurationPresets) are quick-fill shortcuts into
// this same duration — one source of truth.
export function DurationEditor({ durationMs, onChange }: DurationEditorProps) {
  const totalSeconds = Math.round(durationMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const idBase = useId();
  const hintId = `${idBase}-hint`;

  const update = (next: { hours?: number; minutes?: number; seconds?: number }) => {
    const nextHours = clamp(next.hours ?? hours, 0, MAX_HOURS);
    const nextMinutes = clamp(next.minutes ?? minutes, 0, 59);
    const nextSeconds = clamp(next.seconds ?? seconds, 0, 59);
    onChange((nextHours * 3600 + nextMinutes * 60 + nextSeconds) * 1000);
  };

  return (
    <div className="flex flex-col items-center">
      <div role="group" aria-label="Custom duration" className="flex items-end gap-2 sm:gap-3">
        <DurationField
          id={`${idBase}-hours`}
          label="Hours"
          value={hours}
          max={MAX_HOURS}
          describedBy={hintId}
          onChange={(value) => update({ hours: value })}
        />
        <span className="pb-3 font-display text-2xl text-foreground-muted" aria-hidden="true">
          :
        </span>
        <DurationField
          id={`${idBase}-minutes`}
          label="Minutes"
          value={minutes}
          max={59}
          describedBy={hintId}
          onChange={(value) => update({ minutes: value })}
        />
        <span className="pb-3 font-display text-2xl text-foreground-muted" aria-hidden="true">
          :
        </span>
        <DurationField
          id={`${idBase}-seconds`}
          label="Seconds"
          value={seconds}
          max={59}
          describedBy={hintId}
          onChange={(value) => update({ seconds: value })}
        />
      </div>
      <p id={hintId} className="mt-3 text-sm text-foreground-muted">
        Type a duration, then press Start.
      </p>
    </div>
  );
}

type DurationFieldProps = {
  id: string;
  label: string;
  value: number;
  max: number;
  describedBy: string;
  onChange: (value: number) => void;
};

function DurationField({ id, label, value, max, describedBy, onChange }: DurationFieldProps) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-foreground-muted">
        {label}
      </label>
      <input
        id={id}
        type="number"
        inputMode="numeric"
        pattern="[0-9]*"
        min={0}
        max={max}
        step={1}
        value={value}
        aria-describedby={describedBy}
        onFocus={(event) => event.currentTarget.select()}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="h-14 w-16 rounded-lg border border-border bg-surface text-center font-display text-2xl tabular-nums text-foreground shadow-sm transition-colors duration-150 [appearance:textfield] hover:border-foreground-muted/50 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:w-20 sm:text-3xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
    </div>
  );
}
