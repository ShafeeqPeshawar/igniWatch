import { describe, expect, it } from "vitest";
import {
  createStopwatchState,
  getElapsedMs,
  pauseStopwatch,
  recordLap,
  resetStopwatch,
  resumeStopwatch,
  startStopwatch,
} from "./stopwatch";

describe("stopwatch engine", () => {
  it("starts idle with zero elapsed time and no laps", () => {
    const state = createStopwatchState();
    expect(state.status).toBe("idle");
    expect(getElapsedMs(state, 5000)).toBe(0);
    expect(state.laps).toHaveLength(0);
  });

  it("starts running from idle", () => {
    const state = startStopwatch(createStopwatchState(), 1000);
    expect(state.status).toBe("running");
    expect(getElapsedMs(state, 1000)).toBe(0);
    expect(getElapsedMs(state, 3500)).toBe(2500);
  });

  it("ignores start when already running or paused", () => {
    const running = startStopwatch(createStopwatchState(), 0);
    expect(startStopwatch(running, 1000)).toBe(running);

    const paused = pauseStopwatch(running, 1000);
    expect(startStopwatch(paused, 2000)).toBe(paused);
  });

  it("accumulates elapsed time across pause/resume cycles", () => {
    let state = createStopwatchState();
    state = startStopwatch(state, 0);
    state = pauseStopwatch(state, 1000); // 1000ms elapsed
    expect(getElapsedMs(state, 5000)).toBe(1000); // frozen while paused

    state = resumeStopwatch(state, 2000);
    expect(getElapsedMs(state, 2000)).toBe(1000);
    expect(getElapsedMs(state, 2750)).toBe(1750);

    state = pauseStopwatch(state, 3000); // +1000ms -> 2000ms total
    expect(getElapsedMs(state, 9999)).toBe(2000);
  });

  it("ignores pause when not running, and resume when not paused", () => {
    const idle = createStopwatchState();
    expect(pauseStopwatch(idle, 1000)).toBe(idle);

    const running = startStopwatch(idle, 0);
    expect(resumeStopwatch(running, 1000)).toBe(running);
  });

  it("refuses to reset while running, but resets cleanly once paused", () => {
    let state = startStopwatch(createStopwatchState(), 0);
    state = recordLap(state, 500);

    const stillRunning = resetStopwatch(state);
    expect(stillRunning).toBe(state);

    state = pauseStopwatch(state, 1000);
    state = resetStopwatch(state);
    expect(state.status).toBe("idle");
    expect(getElapsedMs(state, 9999)).toBe(0);
    expect(state.laps).toHaveLength(0);
  });

  it("records laps only while running, newest first, with correct splits", () => {
    let state = createStopwatchState();
    expect(recordLap(state, 1000)).toBe(state); // no-op while idle

    state = startStopwatch(state, 0);
    state = recordLap(state, 1000); // lap 1: split 1000, cumulative 1000
    state = recordLap(state, 2750); // lap 2: split 1750, cumulative 2750

    expect(state.laps).toHaveLength(2);
    expect(state.laps[0]).toMatchObject({ lapNumber: 2, lapMs: 1750, cumulativeMs: 2750 });
    expect(state.laps[1]).toMatchObject({ lapNumber: 1, lapMs: 1000, cumulativeMs: 1000 });
  });

  it("computes elapsed time purely from the given timestamp, independent of how many times it's read", () => {
    const state = startStopwatch(createStopwatchState(), 0);
    const readings = Array.from({ length: 50 }, () => getElapsedMs(state, 4321));
    expect(new Set(readings).size).toBe(1);
    expect(readings[0]).toBe(4321);
  });

  it("keeps elapsed time correct across a long-running session with several pauses", () => {
    let state = createStopwatchState();
    state = startStopwatch(state, 0);
    state = pauseStopwatch(state, 45 * 60_000); // 45 min
    state = resumeStopwatch(state, 50 * 60_000); // 5 min gap, not counted
    state = pauseStopwatch(state, 95 * 60_000); // +45 min -> 90 min total
    expect(getElapsedMs(state, 999_999_999)).toBe(90 * 60_000);
  });
});
