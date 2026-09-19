"use client";

import { useId } from "react";
import type { PomodoroPlan } from "@/lib/timing/pomodoro";

type SessionPlanEditorProps = {
  plan: PomodoroPlan;
  onChange: (plan: PomodoroPlan) => void;
};

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, Math.trunc(value)));
}

// Four independent settings (not one combined duration like Countdown's
// H:M:S editor, which is why these are separate bordered fields rather
// than one unified capsule) — minute-based, per the approved decision to
// keep Pomodoro's custom controls simpler than Countdown's.
export function SessionPlanEditor({ plan, onChange }: SessionPlanEditorProps) {
  const idBase = useId();

  const focusMinutes = Math.round(plan.focusMs / 60_000);
  const shortBreakMinutes = Math.round(plan.shortBreakMs / 60_000);
  const longBreakMinutes = Math.round(plan.longBreakMs / 60_000);

  const update = (next: Partial<{ focusMinutes: number; shortBreakMinutes: number; longBreakMinutes: number; sessions: number }>) => {
    onChange({
      focusMs: clamp(next.focusMinutes ?? focusMinutes, 1, 180) * 60_000,
      shortBreakMs: clamp(next.shortBreakMinutes ?? shortBreakMinutes, 1, 180) * 60_000,
      longBreakMs: clamp(next.longBreakMinutes ?? longBreakMinutes, 1, 180) * 60_000,
      focusSessionsTarget: clamp(next.sessions ?? plan.focusSessionsTarget, 1, 12),
    });
  };

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <PlanField
        id={`${idBase}-focus`}
        label="Focus (min)"
        value={focusMinutes}
        max={180}
        onChange={(value) => update({ focusMinutes: value })}
      />
      <PlanField
        id={`${idBase}-short-break`}
        label="Short break (min)"
        value={shortBreakMinutes}
        max={180}
        onChange={(value) => update({ shortBreakMinutes: value })}
      />
      <PlanField
        id={`${idBase}-long-break`}
        label="Long break (min)"
        value={longBreakMinutes}
        max={180}
        onChange={(value) => update({ longBreakMinutes: value })}
      />
      <PlanField
        id={`${idBase}-sessions`}
        label="Sessions"
        value={plan.focusSessionsTarget}
        max={12}
        onChange={(value) => update({ sessions: value })}
      />
    </div>
  );
}

type PlanFieldProps = {
  id: string;
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
};

function PlanField({ id, label, value, max, onChange }: PlanFieldProps) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-3 shadow-sm">
      <input
        id={id}
        type="number"
        inputMode="numeric"
        min={1}
        max={max}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
        className="w-12 bg-transparent text-center font-display text-xl tabular-nums text-foreground [appearance:textfield] sm:text-2xl [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
      />
      <label htmlFor={id} className="text-center text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
        {label}
      </label>
    </div>
  );
}
