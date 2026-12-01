/**
 * Framework-independent Pomodoro engine — same discipline as
 * src/lib/timing/{stopwatch,countdown}.ts: every function is `(state, ...)
 * -> state`, timestamps are always supplied by the caller, and phase
 * transitions are resolved from deadlines, never from counting ticks.
 *
 * Bounded-session model (deliberately with no hidden "long break every N
 * sessions" constant): every non-final completed focus block is followed
 * by a short break; the *final* focus block is followed by a long break;
 * completing that long break completes the whole session. This makes
 * every one of the four configured plan values (focus/short-break/
 * long-break/session count) meaningful, with no separate frequency
 * setting needed.
 */

export type PomodoroPhase = "focus" | "short-break" | "long-break";

// "awaiting-start": the previous phase finished; `phase` already holds the
// *next* phase and `remainingMs` already holds its full duration — but
// targetEndAt is null and no time passes until the user explicitly begins
// it (or, with auto-start on, it's begun immediately at the exact prior
// boundary — see tickPomodoro). Distinct from "paused", which holds a
// *partially elapsed* phase.
export type PomodoroStatus = "configuring" | "running" | "paused" | "awaiting-start" | "completed";

export type PomodoroPlan = {
  focusMs: number;
  shortBreakMs: number;
  longBreakMs: number;
  focusSessionsTarget: number;
};

export type PomodoroState = {
  status: PomodoroStatus;
  phase: PomodoroPhase;
  plan: PomodoroPlan;
  /** How many focus slots have been passed — completed *or* skipped. Drives break type and session completion. */
  focusPeriodsElapsed: number;
  /** How many focus phases genuinely ran to full natural completion (never incremented by skip). Truthful-summary only. */
  completedFocusSessions: number;
  targetEndAt: number | null;
  remainingMs: number;
};

export type PresetId = "classic" | "deep-work" | "custom";

export const CLASSIC_PLAN: PomodoroPlan = {
  focusMs: 25 * 60_000,
  shortBreakMs: 5 * 60_000,
  longBreakMs: 15 * 60_000,
  focusSessionsTarget: 4,
};

export const DEEP_WORK_PLAN: PomodoroPlan = {
  focusMs: 50 * 60_000,
  shortBreakMs: 10 * 60_000,
  longBreakMs: 20 * 60_000,
  focusSessionsTarget: 3,
};

export const MIN_MINUTES = 1;
export const MAX_MINUTES = 180;
export const MIN_SESSIONS = 1;
export const MAX_SESSIONS = 12;

function clampMinutesMs(ms: number): number {
  const minutes = Math.round(ms / 60_000);
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, minutes)) * 60_000;
}

function clampSessions(value: number): number {
  return Math.min(MAX_SESSIONS, Math.max(MIN_SESSIONS, Math.round(value)));
}

export function clampPlan(plan: PomodoroPlan): PomodoroPlan {
  return {
    focusMs: clampMinutesMs(plan.focusMs),
    shortBreakMs: clampMinutesMs(plan.shortBreakMs),
    longBreakMs: clampMinutesMs(plan.longBreakMs),
    focusSessionsTarget: clampSessions(plan.focusSessionsTarget),
  };
}

export function createPomodoroState(plan: PomodoroPlan): PomodoroState {
  return {
    status: "configuring",
    phase: "focus",
    plan,
    focusPeriodsElapsed: 0,
    completedFocusSessions: 0,
    targetEndAt: null,
    remainingMs: plan.focusMs,
  };
}

/** Only valid before the first start — change the plan mid-session via endSession() first. */
export function configurePlan(state: PomodoroState, plan: PomodoroPlan): PomodoroState {
  if (state.status !== "configuring") return state;
  return createPomodoroState(clampPlan(plan));
}

export function startSession(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== "configuring") return state;
  return { ...state, status: "running", targetEndAt: now + state.remainingMs };
}

export function pausePomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== "running" || state.targetEndAt === null) return state;
  return {
    ...state,
    status: "paused",
    targetEndAt: null,
    remainingMs: Math.max(0, state.targetEndAt - now),
  };
}

export function resumePomodoro(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== "paused") return state;
  return { ...state, status: "running", targetEndAt: now + state.remainingMs };
}

/** awaiting-start -> running, from an explicit timestamp (a user's "Start break" click, or a chained auto-start boundary). */
export function beginNextPhase(state: PomodoroState, now: number): PomodoroState {
  if (state.status !== "awaiting-start") return state;
  return { ...state, status: "running", targetEndAt: now + state.remainingMs };
}

// Refused while running — deliberate and safe, mirroring Countdown's reset.
export function endSession(state: PomodoroState): PomodoroState {
  if (state.status === "running") return state;
  return createPomodoroState(state.plan);
}

export function restartSession(state: PomodoroState, now: number): PomodoroState {
  if (state.status === "running") return state;
  const fresh = createPomodoroState(state.plan);
  return { ...fresh, status: "running", targetEndAt: now + fresh.remainingMs };
}

/**
 * Resolves exactly one phase boundary from its real completion timestamp
 * (the phase's own deadline for a natural completion, or "now" for a
 * skip — never inferred). `wasSkipped` is what keeps the truthful
 * completed-focus counter honest: a skipped focus block still progresses
 * the plan (break type, session completion) but is never counted as
 * completed focus work.
 */
function completePhase(state: PomodoroState, completionTime: number, wasSkipped: boolean): PomodoroState {
  if (state.phase === "focus") {
    const focusPeriodsElapsed = state.focusPeriodsElapsed + 1;
    const completedFocusSessions = wasSkipped ? state.completedFocusSessions : state.completedFocusSessions + 1;
    const isFinalFocus = focusPeriodsElapsed >= state.plan.focusSessionsTarget;
    const nextPhase: PomodoroPhase = isFinalFocus ? "long-break" : "short-break";
    const nextDuration = isFinalFocus ? state.plan.longBreakMs : state.plan.shortBreakMs;
    return {
      ...state,
      status: "awaiting-start",
      phase: nextPhase,
      focusPeriodsElapsed,
      completedFocusSessions,
      targetEndAt: null,
      remainingMs: nextDuration,
    };
  }

  if (state.phase === "long-break") {
    // The long break only ever follows the final focus block — completing
    // it (naturally or by skip) completes the whole session.
    return { ...state, status: "completed", targetEndAt: null, remainingMs: 0 };
  }

  // short-break ends (naturally or skipped) -> back to focus.
  return { ...state, status: "awaiting-start", phase: "focus", targetEndAt: null, remainingMs: state.plan.focusMs };
}

/**
 * The user explicitly ends the current phase early. Valid from running,
 * paused, or awaiting-start (an unstarted phase may be skipped outright).
 * Follows the same auto-start/manual rule as a natural completion: with
 * auto-start on, the next phase begins immediately at `now`; with it off,
 * the result lands in awaiting-start regardless.
 */
export function skipPhase(state: PomodoroState, now: number, autoStart: boolean): PomodoroState {
  if (state.status !== "running" && state.status !== "paused" && state.status !== "awaiting-start") {
    return state;
  }
  const resolved = completePhase(state, now, true);
  if (autoStart && resolved.status === "awaiting-start") {
    return beginNextPhase(resolved, now);
  }
  return resolved;
}

/**
 * The render-driven deadline check. With auto-start off, resolves at most
 * the phase that was actually running — whatever comes next always waits
 * for an explicit user action, however much real time has passed since.
 * With auto-start on, chains forward through however many additional
 * phase boundaries have *also* already passed (e.g. a long-backgrounded
 * tab), computing each new boundary only from the previous *exact*
 * boundary plus that phase's duration — never by re-reading `now`
 * mid-chain — so there is no accumulated drift regardless of how many
 * phases are resolved in one call.
 */
export function tickPomodoro(state: PomodoroState, now: number, autoStart: boolean): PomodoroState {
  if (state.status !== "running" || state.targetEndAt === null) return state;
  if (now < state.targetEndAt) return state;

  const resolved = completePhase(state, state.targetEndAt, false);
  if (!autoStart || resolved.status === "completed") return resolved;

  let boundary = state.targetEndAt;
  let current = beginNextPhase(resolved, boundary);

  while (current.status === "running" && current.targetEndAt !== null && current.targetEndAt <= now) {
    boundary = current.targetEndAt;
    const next = completePhase(current, boundary, false);
    if (next.status === "completed") return next;
    current = beginNextPhase(next, boundary);
  }

  return current;
}

export function getRemainingMs(state: PomodoroState, now: number): number {
  if (state.status === "running" && state.targetEndAt !== null) {
    return Math.max(0, state.targetEndAt - now);
  }
  return state.remainingMs;
}

// --- Session plan field editing ----------------------------------------

export type PlanFieldInput = {
  /** The parsed integer, or null while the raw text is empty or not a plain non-negative integer. */
  value: number | null;
  /** True only when `value` is a non-null integer within [min, max] — the one thing a caller should gate a commit on. */
  isValid: boolean;
};

/**
 * Parses a Session Plan numeric field's raw text as the user is actively
 * typing it — deliberately permissive about *shape* (empty, a bare "0", a
 * number past `max`) so a field can be freely cleared and retyped without
 * being forced back to a clamped value after every keystroke. Never
 * clamps or rewrites `raw` itself; `isValid` is the only gate a caller
 * should use before committing into a PomodoroPlan.
 */
export function parsePlanFieldInput(raw: string, min: number, max: number): PlanFieldInput {
  const trimmed = raw.trim();
  if (trimmed === "" || !/^\d+$/.test(trimmed)) {
    return { value: null, isValid: false };
  }
  const value = Number.parseInt(trimmed, 10);
  return { value, isValid: value >= min && value <= max };
}

/**
 * True once a field's in-progress text cannot resolve to a valid value —
 * the one thing that should ever gate the Start action. `draft === null`
 * means "no pending edit, mirrors the last committed value," which can
 * never block: only an edit actually in progress (or left unresolved)
 * does.
 */
export function isPlanFieldBlocking(draft: string | null, min: number, max: number): boolean {
  if (draft === null) return false;
  return !parsePlanFieldInput(draft, min, max).isValid;
}

/** Aggregates every Session Plan field's current draft into one Start-gating verdict — true the moment any single field is blocking. */
export function isPlanEditingBlocked(
  fields: ReadonlyArray<{ draft: string | null; min: number; max: number }>,
): boolean {
  return fields.some((field) => isPlanFieldBlocking(field.draft, field.min, field.max));
}

/**
 * The exact validation message a Session Plan field should show beneath
 * it, or null once nothing needs to be shown. Empty and out-of-range are
 * deliberately different messages: "Required" explains an empty field
 * without implying a specific number was rejected, while the range
 * message only ever applies once the user has actually entered something.
 */
export function planFieldValidationMessage(draft: string | null, min: number, max: number): string | null {
  if (draft === null) return null;
  if (draft.trim() === "") return "Required";
  const parsed = parsePlanFieldInput(draft, min, max);
  return parsed.isValid ? null : `Enter ${min}–${max}`;
}

export type PlanFieldCommitOutcome = { committed: true; value: number } | { committed: false };

/**
 * The single decision a Session Plan field makes on blur or Enter (Enter
 * simply triggers the same blur path): commit the draft if, and only if,
 * it fully resolves to an in-range value — otherwise leave it exactly as
 * typed. This is what keeps an in-progress edit from ever silently
 * reverting to a stale value *or* silently committing a value the user
 * hasn't finished typing yet.
 */
export function resolvePlanFieldBlur(draft: string, min: number, max: number): PlanFieldCommitOutcome {
  const parsed = parsePlanFieldInput(draft, min, max);
  if (parsed.isValid && parsed.value !== null) {
    return { committed: true, value: parsed.value };
  }
  return { committed: false };
}

// --- Preference persistence -------------------------------------------

export function resolveStoredAutoStart(raw: string | null): boolean {
  return raw === "on";
}

type StoredPlan = {
  presetId: PresetId;
  focusMs: number;
  shortBreakMs: number;
  longBreakMs: number;
  focusSessionsTarget: number;
};

export type ResolvedPlan = { presetId: PresetId; plan: PomodoroPlan };

export const DEFAULT_RESOLVED_PLAN: ResolvedPlan = { presetId: "classic", plan: CLASSIC_PLAN };

/** Any malformed/unrecognized stored value falls back to Classic — never a broken or partial plan. */
export function resolveStoredPlan(raw: string | null): ResolvedPlan {
  if (raw === null) return DEFAULT_RESOLVED_PLAN;
  try {
    return resolveStoredPlanValue(JSON.parse(raw));
  } catch {
    // Malformed JSON — fall through to the default.
  }
  return DEFAULT_RESOLVED_PLAN;
}

/** Same as `resolveStoredPlan`, for an already-parsed value (the JSON preference store's resolver). */
export function resolveStoredPlanValue(value: unknown): ResolvedPlan {
  if (typeof value !== "object" || value === null) return DEFAULT_RESOLVED_PLAN;
  const parsed = value as Partial<StoredPlan>;
  if (parsed.presetId === "classic") return { presetId: "classic", plan: CLASSIC_PLAN };
  if (parsed.presetId === "deep-work") return { presetId: "deep-work", plan: DEEP_WORK_PLAN };
  if (
    parsed.presetId === "custom" &&
    typeof parsed.focusMs === "number" &&
    typeof parsed.shortBreakMs === "number" &&
    typeof parsed.longBreakMs === "number" &&
    typeof parsed.focusSessionsTarget === "number"
  ) {
    return {
      presetId: "custom",
      plan: clampPlan({
        focusMs: parsed.focusMs,
        shortBreakMs: parsed.shortBreakMs,
        longBreakMs: parsed.longBreakMs,
        focusSessionsTarget: parsed.focusSessionsTarget,
      }),
    };
  }
  return DEFAULT_RESOLVED_PLAN;
}

/** Value equality for plans (stored plans are fresh objects, so identity can't be used). */
export function plansEqual(a: PomodoroPlan, b: PomodoroPlan): boolean {
  return (
    a.focusMs === b.focusMs &&
    a.shortBreakMs === b.shortBreakMs &&
    a.longBreakMs === b.longBreakMs &&
    a.focusSessionsTarget === b.focusSessionsTarget
  );
}
