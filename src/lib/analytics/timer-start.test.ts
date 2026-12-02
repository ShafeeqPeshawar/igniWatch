import { describe, expect, it } from "vitest";
import { isCountdownRunStart, isPomodoroSessionStart, isStopwatchRunStart } from "./timer-start";
import { createStopwatchState, pauseStopwatch, recordLap, resumeStopwatch, startStopwatch } from "@/lib/timing/stopwatch";
import { createCountdownState, pauseCountdown, restartCountdown, startCountdown, tickCountdown } from "@/lib/timing/countdown";
import {
  beginNextPhase,
  createPomodoroState,
  pausePomodoro,
  restartSession,
  startSession,
  tickPomodoro,
} from "@/lib/timing/pomodoro";

describe("Stopwatch timer starts", () => {
  it("counts Start from idle only, never resume or lap", () => {
    const idle = createStopwatchState();
    expect(isStopwatchRunStart("start", idle.status)).toBe(true);
    const running = startStopwatch(idle, 1000);
    expect(isStopwatchRunStart("start", running.status)).toBe(false); // engine ignores it too
    const lapped = recordLap(running, 2000);
    expect(isStopwatchRunStart("start", lapped.status)).toBe(false);
    const paused = pauseStopwatch(lapped, 3000);
    expect(isStopwatchRunStart("start", paused.status)).toBe(false);
    expect(resumeStopwatch(paused, 4000).status).toBe("running"); // resume has no counting path at all
  });

  it("agrees with the engine: counted exactly when start changes the state", () => {
    const idle = createStopwatchState();
    for (const state of [idle, startStopwatch(idle, 1), pauseStopwatch(startStopwatch(idle, 1), 2)]) {
      expect(isStopwatchRunStart("start", state.status)).toBe(startStopwatch(state, 5) !== state);
    }
  });
});

describe("Countdown timer starts", () => {
  const configuring = createCountdownState(60_000);
  const running = startCountdown(configuring, 0);
  const paused = pauseCountdown(running, 10_000);
  const completed = tickCountdown(running, 61_000);

  it("counts Start from configuring and Restart from paused or completed", () => {
    expect(completed.status).toBe("completed");
    expect(isCountdownRunStart("start", configuring.status)).toBe(true);
    expect(isCountdownRunStart("restart", paused.status)).toBe(true);
    expect(isCountdownRunStart("restart", completed.status)).toBe(true);
  });

  it("never counts while running (the engine ignores Start/Restart then)", () => {
    expect(isCountdownRunStart("start", running.status)).toBe(false);
    expect(isCountdownRunStart("restart", running.status)).toBe(false);
    expect(restartCountdown(running, 1)).toBe(running);
  });

  it("agrees with the engine for every status", () => {
    for (const state of [configuring, running, paused, completed]) {
      expect(isCountdownRunStart("start", state.status)).toBe(startCountdown(state, 5) !== state);
      expect(isCountdownRunStart("restart", state.status)).toBe(restartCountdown(state, 5) !== state);
    }
  });
});

describe("Pomodoro timer starts", () => {
  const plan = { focusMs: 60_000, shortBreakMs: 30_000, longBreakMs: 90_000, focusSessionsTarget: 2 };
  const configuring = createPomodoroState(plan);
  const running = startSession(configuring, 0);

  it("counts a new session (Start from configuring), not its phases", () => {
    expect(isPomodoroSessionStart("start", configuring.status)).toBe(true);
    // Phase ends with auto-start on: running → running, no new start.
    const autoNext = tickPomodoro(running, 61_000, true);
    expect(autoNext.status).toBe("running");
    expect(isPomodoroSessionStart("start", autoNext.status)).toBe(false);
    // Auto-start off: awaiting the next phase; "Start Break" is beginNextPhase, which never counts.
    const awaiting = tickPomodoro(running, 61_000, false);
    expect(isPomodoroSessionStart("start", awaiting.status)).toBe(false);
    expect(startSession(awaiting, 62_000)).toBe(awaiting);
    expect(beginNextPhase(awaiting, 62_000).status).toBe("running");
  });

  it("counts Restart (a fresh session) when not running; never while running", () => {
    const paused = pausePomodoro(running, 10_000);
    expect(isPomodoroSessionStart("restart", paused.status)).toBe(true);
    expect(isPomodoroSessionStart("restart", running.status)).toBe(false);
    expect(restartSession(running, 1)).toBe(running);
  });

  it("agrees with the engine for every status", () => {
    const paused = pausePomodoro(running, 10_000);
    const awaiting = tickPomodoro(running, 61_000, false);
    for (const state of [configuring, running, paused, awaiting]) {
      expect(isPomodoroSessionStart("start", state.status)).toBe(startSession(state, 5) !== state);
      expect(isPomodoroSessionStart("restart", state.status)).toBe(restartSession(state, 5) !== state);
    }
  });
});
