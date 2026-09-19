import { describe, expect, it } from "vitest";
import {
  configureCountdown,
  createCountdownState,
  getRemainingMs,
  pauseCountdown,
  resetCountdown,
  restartCountdown,
  resumeCountdown,
  startCountdown,
  tickCountdown,
} from "./countdown";

describe("countdown engine", () => {
  it("starts configuring with the given duration as the remaining time", () => {
    const state = createCountdownState(5 * 60_000);
    expect(state.status).toBe("configuring");
    expect(getRemainingMs(state, 0)).toBe(5 * 60_000);
  });

  it("clamps durations below the 1-second minimum, handling zero/negative input", () => {
    expect(createCountdownState(0).durationMs).toBe(1000);
    expect(createCountdownState(-5000).durationMs).toBe(1000);
  });

  it("configure only applies while configuring", () => {
    const configuring = createCountdownState(60_000);
    const reconfigured = configureCountdown(configuring, 120_000);
    expect(reconfigured.durationMs).toBe(120_000);

    const running = startCountdown(reconfigured, 0);
    const attempted = configureCountdown(running, 999_000);
    expect(attempted).toBe(running); // no-op once running
  });

  it("counts down from a timestamp deadline, not by subtraction", () => {
    const state = startCountdown(createCountdownState(60_000), 1_000);
    expect(getRemainingMs(state, 1_000)).toBe(60_000);
    expect(getRemainingMs(state, 21_000)).toBe(40_000);
    expect(getRemainingMs(state, 61_000)).toBe(0);
  });

  it("never reports negative remaining time when now is past the deadline", () => {
    const state = startCountdown(createCountdownState(10_000), 0);
    expect(getRemainingMs(state, 999_999)).toBe(0);
  });

  it("pauses by freezing remaining time, and resumes from exactly that value", () => {
    let state = startCountdown(createCountdownState(60_000), 0);
    state = pauseCountdown(state, 25_000); // 35s left
    expect(getRemainingMs(state, 999_999)).toBe(35_000); // frozen regardless of now

    state = resumeCountdown(state, 100_000);
    expect(getRemainingMs(state, 100_000)).toBe(35_000);
    expect(getRemainingMs(state, 110_000)).toBe(25_000);
  });

  it("ignores pause when not running, and resume when not paused", () => {
    const configuring = createCountdownState(60_000);
    expect(pauseCountdown(configuring, 0)).toBe(configuring);

    const running = startCountdown(configuring, 0);
    expect(resumeCountdown(running, 0)).toBe(running);
  });

  it("advances to completed exactly when now reaches the deadline, and stays there", () => {
    const running = startCountdown(createCountdownState(10_000), 0);
    expect(tickCountdown(running, 9_999).status).toBe("running");

    const completed = tickCountdown(running, 10_000);
    expect(completed.status).toBe("completed");
    expect(getRemainingMs(completed, 10_000)).toBe(0);

    // Idempotent — ticking an already-completed state changes nothing further.
    expect(tickCountdown(completed, 999_999)).toBe(completed);
  });

  it("completes correctly even when now is well past the deadline (e.g. tab was backgrounded)", () => {
    const running = startCountdown(createCountdownState(10_000), 0);
    const completed = tickCountdown(running, 5 * 60_000);
    expect(completed.status).toBe("completed");
    expect(getRemainingMs(completed, 5 * 60_000)).toBe(0);
  });

  it("handles repeated completion cycles correctly (restart after completing, then complete again)", () => {
    // Closes out the Phase 3 refinement pass's technical review of the
    // render-time completion transition in use-countdown.ts: this confirms
    // the underlying engine itself has no "sticky" state that would make a
    // second completion behave differently from the first.
    const running = startCountdown(createCountdownState(10_000), 0);
    const firstCompletion = tickCountdown(running, 10_000);
    expect(firstCompletion.status).toBe("completed");

    const restarted = restartCountdown(firstCompletion, 20_000);
    expect(restarted.status).toBe("running");
    expect(getRemainingMs(restarted, 20_000)).toBe(10_000);

    expect(tickCountdown(restarted, 25_000).status).toBe("running");
    const secondCompletion = tickCountdown(restarted, 30_000);
    expect(secondCompletion.status).toBe("completed");
    expect(getRemainingMs(secondCompletion, 30_000)).toBe(0);
  });

  it("refuses to reset while running, but resets cleanly once paused or completed", () => {
    const running = startCountdown(createCountdownState(60_000), 0);
    expect(resetCountdown(running)).toBe(running);

    const paused = pauseCountdown(running, 20_000);
    const resetFromPaused = resetCountdown(paused);
    expect(resetFromPaused.status).toBe("configuring");
    expect(getRemainingMs(resetFromPaused, 999_999)).toBe(60_000);

    const completed = tickCountdown(running, 60_000);
    const resetFromCompleted = resetCountdown(completed);
    expect(resetFromCompleted.status).toBe("configuring");
    expect(getRemainingMs(resetFromCompleted, 999_999)).toBe(60_000);
  });

  it("restarts from the full configured duration, refused only while running", () => {
    const running = startCountdown(createCountdownState(60_000), 0);
    expect(restartCountdown(running, 30_000)).toBe(running);

    const paused = pauseCountdown(running, 40_000);
    const restarted = restartCountdown(paused, 100_000);
    expect(restarted.status).toBe("running");
    expect(getRemainingMs(restarted, 100_000)).toBe(60_000);
    expect(getRemainingMs(restarted, 130_000)).toBe(30_000);
  });

  it("handles long durations (over an hour) correctly", () => {
    const twoHours = 2 * 60 * 60_000;
    const state = startCountdown(createCountdownState(twoHours), 0);
    expect(getRemainingMs(state, 60 * 60_000)).toBe(twoHours - 60 * 60_000);
    expect(tickCountdown(state, twoHours).status).toBe("completed");
  });

  it("computes remaining time purely from the given timestamp, independent of how many times it's read", () => {
    const state = startCountdown(createCountdownState(60_000), 0);
    const readings = Array.from({ length: 50 }, () => getRemainingMs(state, 12_345));
    expect(new Set(readings).size).toBe(1);
    expect(readings[0]).toBe(60_000 - 12_345);
  });
});
