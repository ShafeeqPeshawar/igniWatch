"use client";

import { useEffect, useId, useState, type ChangeEvent, type KeyboardEvent } from "react";
import {
  MAX_MINUTES,
  MAX_SESSIONS,
  MIN_MINUTES,
  MIN_SESSIONS,
  isPlanEditingBlocked,
  isPlanFieldBlocking,
  planFieldValidationMessage,
  resolvePlanFieldBlur,
  type PomodoroPlan,
} from "@/lib/timing/pomodoro";

type SessionPlanEditorProps = {
  plan: PomodoroPlan;
  onChange: (plan: PomodoroPlan) => void;
  /** Reported every time any field's blocking state changes, live — not just on blur — so a caller can gate its own "Start" action in step with what's on screen. */
  onValidityChange: (isValid: boolean) => void;
};

type PlanFieldKey = "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes" | "sessions";

const FIELD_KEYS: readonly PlanFieldKey[] = ["focusMinutes", "shortBreakMinutes", "longBreakMinutes", "sessions"];

const FIELD_BOUNDS: Record<PlanFieldKey, { min: number; max: number }> = {
  focusMinutes: { min: MIN_MINUTES, max: MAX_MINUTES },
  shortBreakMinutes: { min: MIN_MINUTES, max: MAX_MINUTES },
  longBreakMinutes: { min: MIN_MINUTES, max: MAX_MINUTES },
  sessions: { min: MIN_SESSIONS, max: MAX_SESSIONS },
};

// Four independent settings (not one combined duration like Countdown's
// H:M:S editor, which is why these are separate bordered fields rather
// than one unified capsule) — minute-based, per the approved decision to
// keep Pomodoro's custom controls simpler than Countdown's.
//
// Editing model (Phase 9H, final round): each field's in-progress text is
// a *draft*, held here (not inside the field itself) as
// `Partial<Record<PlanFieldKey, string>>` — present only while that field
// has an unresolved edit. Typing never commits anything (fixing an
// earlier bug where an intermediate keystroke like "20" while typing
// "200" got written straight into the live plan). Only `resolvePlanFieldBlur`,
// called on blur or Enter, decides whether to commit: a valid final value
// is written into `plan` and the draft is cleared; an invalid or empty one
// is left exactly as typed, with its validation note staying visible
// until the user corrects it — never silently reverted or clamped.
//
// Lifting drafts up here (rather than keeping them local to each field)
// is what lets `isPlanEditingBlocked` compute one Start-gating verdict
// across all four fields without any inter-component effects: every
// keystroke/commit calls `onValidityChange` directly, synchronously, from
// the same event handler that changed the draft — never from a
// useEffect reacting to it, so there's no render-loop or stale-state risk.
export function SessionPlanEditor({ plan, onChange, onValidityChange }: SessionPlanEditorProps) {
  const idBase = useId();
  const [drafts, setDrafts] = useState<Partial<Record<PlanFieldKey, string>>>({});

  // A fresh mount of this editor (switching the preset to Custom) always
  // starts with zero pending drafts. Re-sync the caller's Start-gating
  // flag on mount in case it was left `false` from a previous visit whose
  // invalid field no longer exists — that field's own draft was destroyed
  // along with the rest of this component tree when it unmounted.
  useEffect(() => {
    onValidityChange(true);
  }, [onValidityChange]);

  const focusMinutes = Math.round(plan.focusMs / 60_000);
  const shortBreakMinutes = Math.round(plan.shortBreakMs / 60_000);
  const longBreakMinutes = Math.round(plan.longBreakMs / 60_000);

  const committed: Record<PlanFieldKey, number> = {
    focusMinutes,
    shortBreakMinutes,
    longBreakMinutes,
    sessions: plan.focusSessionsTarget,
  };

  const notifyValidity = (nextDrafts: Partial<Record<PlanFieldKey, string>>) => {
    const blocked = isPlanEditingBlocked(
      FIELD_KEYS.map((key) => ({
        draft: nextDrafts[key] ?? null,
        min: FIELD_BOUNDS[key].min,
        max: FIELD_BOUNDS[key].max,
      })),
    );
    onValidityChange(!blocked);
  };

  const handleDraftChange = (key: PlanFieldKey, raw: string) => {
    const next = { ...drafts, [key]: raw };
    setDrafts(next);
    notifyValidity(next);
  };

  const handleCommit = (key: PlanFieldKey, raw: string) => {
    const { min, max } = FIELD_BOUNDS[key];
    const outcome = resolvePlanFieldBlur(raw, min, max);
    if (!outcome.committed) return; // preserved exactly as typed — nothing to clear, nothing to commit

    onChange({
      focusMs: (key === "focusMinutes" ? outcome.value : committed.focusMinutes) * 60_000,
      shortBreakMs: (key === "shortBreakMinutes" ? outcome.value : committed.shortBreakMinutes) * 60_000,
      longBreakMs: (key === "longBreakMinutes" ? outcome.value : committed.longBreakMinutes) * 60_000,
      focusSessionsTarget: key === "sessions" ? outcome.value : committed.sessions,
    });

    const next = { ...drafts };
    delete next[key];
    setDrafts(next);
    notifyValidity(next);
  };

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <PlanField
        id={`${idBase}-focus`}
        label="Focus (minutes)"
        committedValue={focusMinutes}
        draft={drafts.focusMinutes ?? null}
        min={MIN_MINUTES}
        max={MAX_MINUTES}
        onDraftChange={(raw) => handleDraftChange("focusMinutes", raw)}
        onCommit={(raw) => handleCommit("focusMinutes", raw)}
      />
      <PlanField
        id={`${idBase}-short-break`}
        label="Short break (minutes)"
        committedValue={shortBreakMinutes}
        draft={drafts.shortBreakMinutes ?? null}
        min={MIN_MINUTES}
        max={MAX_MINUTES}
        onDraftChange={(raw) => handleDraftChange("shortBreakMinutes", raw)}
        onCommit={(raw) => handleCommit("shortBreakMinutes", raw)}
      />
      <PlanField
        id={`${idBase}-long-break`}
        label="Long break (minutes)"
        committedValue={longBreakMinutes}
        draft={drafts.longBreakMinutes ?? null}
        min={MIN_MINUTES}
        max={MAX_MINUTES}
        onDraftChange={(raw) => handleDraftChange("longBreakMinutes", raw)}
        onCommit={(raw) => handleCommit("longBreakMinutes", raw)}
      />
      <PlanField
        id={`${idBase}-sessions`}
        label="Sessions"
        committedValue={plan.focusSessionsTarget}
        draft={drafts.sessions ?? null}
        min={MIN_SESSIONS}
        max={MAX_SESSIONS}
        onDraftChange={(raw) => handleDraftChange("sessions", raw)}
        onCommit={(raw) => handleCommit("sessions", raw)}
      />
    </div>
  );
}

type PlanFieldProps = {
  id: string;
  label: string;
  committedValue: number;
  /** null = no pending edit; the field mirrors `committedValue`. */
  draft: string | null;
  min: number;
  max: number;
  onDraftChange: (raw: string) => void;
  onCommit: (raw: string) => void;
};

// The validation line beneath each field is always rendered (reserving
// its line height) — only its visibility/content toggles, never its
// mount state. A conditionally-mounted line here would reintroduce, on
// this same page, the exact class of layout shift already fixed (across
// several rounds) in pomodoro-app.tsx/pomodoro-controls.tsx. Styling
// follows this codebase's existing validation convention (see
// converter/nonexistent-notice.tsx) of a restrained, no-red,
// no-alarm-iconography notice rather than a "form error" red treatment.
// The message text itself ("Required" vs. the out-of-range message)
// comes from `planFieldValidationMessage` — kept in lib/timing/pomodoro.ts
// so it's unit-testable without a DOM.
function PlanField({ id, label, committedValue, draft, min, max, onDraftChange, onCommit }: PlanFieldProps) {
  const errorId = `${id}-error`;
  const isBlocking = isPlanFieldBlocking(draft, min, max);
  const displayValue = draft ?? String(committedValue);
  const message = planFieldValidationMessage(draft, min, max);

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    const next = event.target.value;
    // Reject anything that isn't plain digits (or empty, mid-edit) at the
    // keystroke itself — never commits, just updates the draft.
    if (next !== "" && !/^\d*$/.test(next)) return;
    onDraftChange(next);
  };

  const handleBlur = () => {
    if (draft !== null) {
      onCommit(draft);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.currentTarget.blur();
    }
  };

  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-3 shadow-sm transition-colors duration-150 focus-within:border-accent/50">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete="off"
        value={displayValue}
        onChange={handleChange}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        aria-invalid={isBlocking ? "true" : undefined}
        aria-describedby={errorId}
        className="w-14 cursor-text bg-transparent text-center font-display text-xl tabular-nums text-foreground outline-none sm:text-2xl"
      />
      <label htmlFor={id} className="text-center text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
        {label}
      </label>
      <p
        id={errorId}
        aria-live="polite"
        className={`text-center text-[10px] font-medium text-foreground ${message ? "" : "invisible"}`}
      >
        {message ?? " "}
      </p>
    </div>
  );
}
