/**
 * Which user actions count as a "timer start" for owner analytics.
 * Pure rules over the status the action was taken from. They mirror the
 * engines' own guards (lib/timing), so an action that the engine ignores is
 * never counted.
 *
 * Counted: a new run or a new Pomodoro session.
 * - Stopwatch `start` from idle.
 * - Countdown `start` from configuring, and `restart` from any non-running
 *   status (it begins a fresh run at the full duration).
 * - Pomodoro `start` from configuring (a new session), and `restart` from
 *   any non-running status (it begins a fresh session).
 *
 * Never counted: resume, pause, lap, reset, skip, beginning the next
 * Pomodoro phase (by hand or by auto-start), or ending a session.
 */
export type TimerStartAction = "start" | "restart";

export function isStopwatchRunStart(action: TimerStartAction, status: string): boolean {
  return action === "start" && status === "idle";
}

export function isCountdownRunStart(action: TimerStartAction, status: string): boolean {
  if (action === "start") return status === "configuring";
  return status !== "running";
}

export function isPomodoroSessionStart(action: TimerStartAction, status: string): boolean {
  if (action === "start") return status === "configuring";
  return status !== "running";
}

/**
 * Ambient Sounds: "started playing a sound" is idle → playing through Play.
 * Resuming after a pause (paused → playing) is the timers' "resume" and
 * doesn't count. Neither does an alarm interruption ending, which goes
 * through a different path.
 */
export function isAmbientPlaybackStart(previousStatus: string, nextStatus: string): boolean {
  return previousStatus === "idle" && nextStatus === "playing";
}
