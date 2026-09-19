/**
 * Framework-independent stopwatch engine. No React, no timers of its own —
 * every function takes the current time as an explicit `now` parameter and
 * returns a new state. Elapsed time is always derived from timestamps
 * (start/resume instants + accumulated completed segments), never from a
 * count of calls or ticks, so it stays correct regardless of how often —
 * or how irregularly, e.g. under background-tab throttling — it's read.
 */

export type StopwatchStatus = "idle" | "running" | "paused";

export type StopwatchLap = {
  lapNumber: number;
  /** Duration of this lap alone (time since the previous lap, or since start). */
  lapMs: number;
  /** Total elapsed time at the moment this lap was recorded. */
  cumulativeMs: number;
};

export type StopwatchState = {
  status: StopwatchStatus;
  /** Timestamp the current running segment began. Null unless running. */
  startedAt: number | null;
  /** Elapsed time accumulated from completed running segments. */
  accumulatedMs: number;
  /** Newest lap first. */
  laps: StopwatchLap[];
};

export function createStopwatchState(): StopwatchState {
  return { status: "idle", startedAt: null, accumulatedMs: 0, laps: [] };
}

export function startStopwatch(state: StopwatchState, now: number): StopwatchState {
  if (state.status !== "idle") return state;
  return { ...state, status: "running", startedAt: now };
}

export function pauseStopwatch(state: StopwatchState, now: number): StopwatchState {
  if (state.status !== "running" || state.startedAt === null) return state;
  return {
    ...state,
    status: "paused",
    startedAt: null,
    accumulatedMs: state.accumulatedMs + (now - state.startedAt),
  };
}

export function resumeStopwatch(state: StopwatchState, now: number): StopwatchState {
  if (state.status !== "paused") return state;
  return { ...state, status: "running", startedAt: now };
}

// Reset is refused while running — it only takes effect once paused, so a
// moment of active timing can never be lost to an accidental reset.
export function resetStopwatch(state: StopwatchState): StopwatchState {
  if (state.status === "running") return state;
  return createStopwatchState();
}

export function recordLap(state: StopwatchState, now: number): StopwatchState {
  if (state.status !== "running") return state;
  const cumulativeMs = getElapsedMs(state, now);
  const previousCumulativeMs = state.laps[0]?.cumulativeMs ?? 0;
  const lap: StopwatchLap = {
    lapNumber: state.laps.length + 1,
    lapMs: cumulativeMs - previousCumulativeMs,
    cumulativeMs,
  };
  return { ...state, laps: [lap, ...state.laps] };
}

export function getElapsedMs(state: StopwatchState, now: number): number {
  if (state.status === "running" && state.startedAt !== null) {
    return state.accumulatedMs + (now - state.startedAt);
  }
  return state.accumulatedMs;
}
