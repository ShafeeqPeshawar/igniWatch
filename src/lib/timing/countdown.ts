/**
 * Framework-independent countdown engine — the same shape of discipline as
 * src/lib/timing/stopwatch.ts: every function takes `(state, now)`, `now`
 * is always supplied by the caller (never read internally), and remaining
 * time is always derived from a deadline timestamp, never from repeated
 * subtraction. This is what keeps it correct across render throttling,
 * background tabs, and however long it's been since the last read.
 */

export type CountdownStatus = "configuring" | "running" | "paused" | "completed";

export type CountdownState = {
  status: CountdownStatus;
  /** The configured total duration — what Reset returns to. */
  durationMs: number;
  /** Timestamp the countdown reaches zero. Set only while running. */
  targetEndAt: number | null;
  /** Authoritative remaining time whenever not running (configuring/paused/completed). */
  remainingMs: number;
};

const MIN_DURATION_MS = 1000;

function clampDuration(durationMs: number): number {
  return Math.max(MIN_DURATION_MS, Math.round(durationMs));
}

export function createCountdownState(durationMs: number): CountdownState {
  const clamped = clampDuration(durationMs);
  return { status: "configuring", durationMs: clamped, targetEndAt: null, remainingMs: clamped };
}

/** Only valid before the first start — change duration mid-run via reset() first. */
export function configureCountdown(state: CountdownState, durationMs: number): CountdownState {
  if (state.status !== "configuring") return state;
  const clamped = clampDuration(durationMs);
  return { ...state, durationMs: clamped, remainingMs: clamped };
}

export function startCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status !== "configuring") return state;
  return { ...state, status: "running", targetEndAt: now + state.remainingMs };
}

export function pauseCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status !== "running" || state.targetEndAt === null) return state;
  return {
    ...state,
    status: "paused",
    targetEndAt: null,
    remainingMs: Math.max(0, state.targetEndAt - now),
  };
}

export function resumeCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status !== "paused") return state;
  return { ...state, status: "running", targetEndAt: now + state.remainingMs };
}

// Refused while running — deliberate and safe, mirroring the stopwatch's
// reset (must pause first, so an active countdown can't be discarded by
// accident).
export function resetCountdown(state: CountdownState): CountdownState {
  if (state.status === "running") return state;
  return { ...state, status: "configuring", targetEndAt: null, remainingMs: state.durationMs };
}

// Immediately begins again from the configured duration — the fast "start
// over" action, distinct from reset() (which stops and returns to
// configuring). Also refused while running: the value of a one-tap restart
// is speed, not overriding an in-progress countdown without pausing first.
export function restartCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status === "running") return state;
  return { ...state, status: "running", targetEndAt: now + state.durationMs, remainingMs: state.durationMs };
}

/** Advances running -> completed once the deadline has passed. Idempotent. */
export function tickCountdown(state: CountdownState, now: number): CountdownState {
  if (state.status !== "running" || state.targetEndAt === null) return state;
  if (now >= state.targetEndAt) {
    return { ...state, status: "completed", targetEndAt: null, remainingMs: 0 };
  }
  return state;
}

export function getRemainingMs(state: CountdownState, now: number): number {
  if (state.status === "running" && state.targetEndAt !== null) {
    return Math.max(0, state.targetEndAt - now);
  }
  return state.remainingMs;
}
