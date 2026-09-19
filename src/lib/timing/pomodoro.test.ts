import { describe, expect, it } from "vitest";
import {
  CLASSIC_PLAN,
  DEEP_WORK_PLAN,
  beginNextPhase,
  configurePlan,
  createPomodoroState,
  endSession,
  getRemainingMs,
  pausePomodoro,
  resolveStoredAutoStart,
  resolveStoredPlan,
  restartSession,
  resumePomodoro,
  skipPhase,
  startSession,
  tickPomodoro,
  type PomodoroPlan,
  type PomodoroState,
} from "./pomodoro";

function advance(state: PomodoroState, boundary: number, autoStart: boolean): PomodoroState {
  return tickPomodoro(state, boundary, autoStart);
}

describe("Classic plan — full sequence (auto-start), matching the approved final-break model", () => {
  it("focus1 -> short -> focus2 -> short -> focus3 -> short -> focus4 -> long -> completed", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    expect(s.phase).toBe("focus");
    expect(s.targetEndAt).toBe(1_500_000);

    s = advance(s, 1_500_000, true); // focus1 done
    expect(s.status).toBe("running");
    expect(s.phase).toBe("short-break");
    expect(s.focusPeriodsElapsed).toBe(1);
    expect(s.completedFocusSessions).toBe(1);
    expect(s.targetEndAt).toBe(1_800_000);

    s = advance(s, 1_800_000, true); // short1 done -> focus2
    expect(s.phase).toBe("focus");
    expect(s.targetEndAt).toBe(3_300_000);

    s = advance(s, 3_300_000, true); // focus2 done
    expect(s.phase).toBe("short-break");
    expect(s.completedFocusSessions).toBe(2);
    expect(s.targetEndAt).toBe(3_600_000);

    s = advance(s, 3_600_000, true); // short2 done -> focus3
    expect(s.phase).toBe("focus");
    expect(s.targetEndAt).toBe(5_100_000);

    s = advance(s, 5_100_000, true); // focus3 done
    expect(s.phase).toBe("short-break");
    expect(s.completedFocusSessions).toBe(3);
    expect(s.targetEndAt).toBe(5_400_000);

    s = advance(s, 5_400_000, true); // short3 done -> focus4
    expect(s.phase).toBe("focus");
    expect(s.targetEndAt).toBe(6_900_000);

    s = advance(s, 6_900_000, true); // focus4 done -> FINAL -> long break, not short
    expect(s.phase).toBe("long-break");
    expect(s.focusPeriodsElapsed).toBe(4);
    expect(s.completedFocusSessions).toBe(4);
    expect(s.targetEndAt).toBe(7_800_000);

    s = advance(s, 7_800_000, true); // long break done -> whole session complete
    expect(s.status).toBe("completed");
    expect(s.completedFocusSessions).toBe(4);
  });
});

describe("Deep Work plan — full sequence", () => {
  it("focus1 -> short -> focus2 -> short -> focus3 -> long -> completed", () => {
    let s = startSession(createPomodoroState(DEEP_WORK_PLAN), 0);

    s = advance(s, 3_000_000, true); // focus1
    expect(s.phase).toBe("short-break");

    s = advance(s, 3_600_000, true); // short1 -> focus2
    expect(s.phase).toBe("focus");

    s = advance(s, 6_600_000, true); // focus2
    expect(s.phase).toBe("short-break");
    expect(s.completedFocusSessions).toBe(2);

    s = advance(s, 7_200_000, true); // short2 -> focus3
    expect(s.phase).toBe("focus");

    s = advance(s, 10_200_000, true); // focus3 -> FINAL -> long break
    expect(s.phase).toBe("long-break");
    expect(s.completedFocusSessions).toBe(3);

    s = advance(s, 11_400_000, true); // long break -> complete
    expect(s.status).toBe("completed");
  });
});

describe("Custom plan", () => {
  const plan: PomodoroPlan = { focusMs: 600_000, shortBreakMs: 120_000, longBreakMs: 300_000, focusSessionsTarget: 2 };

  it("focus1 -> short -> focus2 (final) -> long -> completed", () => {
    let s = startSession(createPomodoroState(plan), 0);
    s = advance(s, 600_000, true);
    expect(s.phase).toBe("short-break");

    s = advance(s, 720_000, true);
    expect(s.phase).toBe("focus");

    s = advance(s, 1_320_000, true); // focus2 is the final session for this plan
    expect(s.phase).toBe("long-break");
    expect(s.completedFocusSessions).toBe(2);

    s = advance(s, 1_620_000, true);
    expect(s.status).toBe("completed");
  });
});

describe("manual transitions (auto-start off)", () => {
  it("lands in awaiting-start with the next phase loaded at full duration, and never auto-consumes it", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = tickPomodoro(s, 1_500_000, false);

    expect(s.status).toBe("awaiting-start");
    expect(s.phase).toBe("short-break");
    expect(s.targetEndAt).toBeNull();
    expect(s.remainingMs).toBe(300_000);

    // However much real time passes, it must not silently start or advance.
    const untouched = tickPomodoro(s, 999_999_999, false);
    expect(untouched).toBe(s);
  });

  it("beginNextPhase starts the waiting phase from an explicit timestamp", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = tickPomodoro(s, 1_500_000, false);
    s = beginNextPhase(s, 2_000_000);

    expect(s.status).toBe("running");
    expect(s.phase).toBe("short-break");
    expect(s.targetEndAt).toBe(2_000_000 + 300_000);
  });

  it("beginNextPhase is a no-op outside awaiting-start", () => {
    const running = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    expect(beginNextPhase(running, 500)).toBe(running);
  });
});

describe("background return — auto-start on", () => {
  it("returning before the current deadline changes nothing", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    expect(tickPomodoro(s, 500_000, true)).toBe(s);
  });

  it("returning mid-way through a later phase resolves every boundary in between with no drift", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    // 4,000,000ms: focus1(1.5M), short1(1.8M), focus2(3.3M), short2(3.6M) have
    // all elapsed; now sits inside focus3 (3.6M-5.1M).
    const resolved = tickPomodoro(s, 4_000_000, true);

    expect(resolved.status).toBe("running");
    expect(resolved.phase).toBe("focus");
    expect(resolved.focusPeriodsElapsed).toBe(2);
    expect(resolved.completedFocusSessions).toBe(2);
    expect(resolved.targetEndAt).toBe(5_100_000); // exact boundary, no accumulated drift
    expect(getRemainingMs(resolved, 4_000_000)).toBe(1_100_000);
  });

  it("returning during the final long break resolves correctly", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    const resolved = tickPomodoro(s, 6_950_000, true); // inside 6.9M-7.8M long break

    expect(resolved.status).toBe("running");
    expect(resolved.phase).toBe("long-break");
    expect(resolved.targetEndAt).toBe(7_800_000);
    expect(resolved.completedFocusSessions).toBe(4);
  });

  it("returning after the entire session has elapsed resolves to completed", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    const resolved = tickPomodoro(s, 50_000_000, true);
    expect(resolved.status).toBe("completed");
    expect(resolved.completedFocusSessions).toBe(4);
  });
});

describe("background return — auto-start off", () => {
  it("resolves only the phase that was actually running, however far past now is", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    const resolved = tickPomodoro(s, 50_000_000, false); // would be the whole session, if auto-start were on

    expect(resolved.status).toBe("awaiting-start");
    expect(resolved.phase).toBe("short-break");
    expect(resolved.focusPeriodsElapsed).toBe(1);
    expect(resolved.completedFocusSessions).toBe(1);
  });
});

describe("skip semantics", () => {
  function toRunningShortBreak(): PomodoroState {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = tickPomodoro(s, 1_500_000, true); // focus1 -> running short-break
    expect(s.phase).toBe("short-break");
    expect(s.status).toBe("running");
    return s;
  }

  it("skip a running short break (manual mode) lands on awaiting focus, breaks never affect completedFocusSessions", () => {
    const running = toRunningShortBreak();
    const skipped = skipPhase(running, 1_600_000, false);
    expect(skipped.status).toBe("awaiting-start");
    expect(skipped.phase).toBe("focus");
    expect(skipped.completedFocusSessions).toBe(1); // unchanged from the genuine focus1 completion
  });

  it("skip a paused short break", () => {
    const running = toRunningShortBreak();
    const paused = pausePomodoro(running, 1_600_000);
    const skipped = skipPhase(paused, 1_650_000, false);
    expect(skipped.status).toBe("awaiting-start");
    expect(skipped.phase).toBe("focus");
  });

  it("skip an awaiting (not-yet-started) short break", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = tickPomodoro(s, 1_500_000, false); // awaiting-start, phase=short-break
    expect(s.status).toBe("awaiting-start");
    const skipped = skipPhase(s, 1_500_500, false);
    expect(skipped.status).toBe("awaiting-start");
    expect(skipped.phase).toBe("focus");
  });

  it("skip a running focus phase does NOT count as completed focus work, but still progresses the plan", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    const skipped = skipPhase(s, 100_000, false); // barely into focus1, skip it
    expect(skipped.status).toBe("awaiting-start");
    expect(skipped.phase).toBe("short-break"); // still progresses correctly
    expect(skipped.focusPeriodsElapsed).toBe(1);
    expect(skipped.completedFocusSessions).toBe(0); // <-- not counted
  });

  it("skip a paused focus phase does NOT count as completed", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    const paused = pausePomodoro(s, 100_000);
    const skipped = skipPhase(paused, 150_000, false);
    expect(skipped.completedFocusSessions).toBe(0);
    expect(skipped.focusPeriodsElapsed).toBe(1);
  });

  it("skip an awaiting (not-yet-started) focus phase does NOT count as completed", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = tickPomodoro(s, 1_500_000, false); // awaiting short-break
    s = skipPhase(s, 1_500_100, false); // skip the break -> awaiting focus2
    expect(s.status).toBe("awaiting-start");
    expect(s.phase).toBe("focus");

    const skipped = skipPhase(s, 1_500_200, false); // skip focus2 before it ever ran
    expect(skipped.phase).toBe("short-break");
    expect(skipped.completedFocusSessions).toBe(1); // only focus1's genuine completion counts
    expect(skipped.focusPeriodsElapsed).toBe(2);
  });

  it("skipping every focus session in a plan reaches completion honestly: full progression, zero credited focus work", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    let now = 0;

    for (let i = 0; i < 4; i += 1) {
      now += 10; // skip focus almost immediately
      s = skipPhase(s, now, false); // focus -> awaiting break
      expect(s.status).toBe("awaiting-start");
      now += 10;
      s = skipPhase(s, now, false); // break -> awaiting next (or completed, on the 4th)
    }

    expect(s.status).toBe("completed");
    expect(s.focusPeriodsElapsed).toBe(4);
    expect(s.completedFocusSessions).toBe(0); // every single focus block was skipped
    expect(s.completedFocusSessions * CLASSIC_PLAN.focusMs).toBe(0); // the "minutes focused" a summary would derive
  });

  it("skipping the final long break resolves overall session completion correctly", () => {
    const s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    const nearEnd = tickPomodoro(s, 6_950_000, true); // running, inside the long break
    expect(nearEnd.phase).toBe("long-break");

    const skipped = skipPhase(nearEnd, 7_000_000, true);
    expect(skipped.status).toBe("completed");
    expect(skipped.completedFocusSessions).toBe(4);
  });

  it("skip is a no-op from configuring or completed", () => {
    const configuring = createPomodoroState(CLASSIC_PLAN);
    expect(skipPhase(configuring, 0, false)).toBe(configuring);

    const completed = tickPomodoro(startSession(createPomodoroState(CLASSIC_PLAN), 0), 50_000_000, true);
    expect(completed.status).toBe("completed");
    expect(skipPhase(completed, 0, false)).toBe(completed);
  });
});

describe("pause / resume", () => {
  it("freezes remaining time on pause and resumes from exactly that value", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = pausePomodoro(s, 400_000); // 1,100,000ms left
    expect(getRemainingMs(s, 999_999)).toBe(1_100_000);

    s = resumePomodoro(s, 1_000_000);
    expect(getRemainingMs(s, 1_000_000)).toBe(1_100_000);
    expect(getRemainingMs(s, 1_050_000)).toBe(1_050_000);
  });

  it("ignores pause when not running, and resume when not paused", () => {
    const configuring = createPomodoroState(CLASSIC_PLAN);
    expect(pausePomodoro(configuring, 0)).toBe(configuring);

    const running = startSession(configuring, 0);
    expect(resumePomodoro(running, 0)).toBe(running);
  });
});

describe("end session / restart", () => {
  it("end session is refused while running, resets cleanly once paused", () => {
    const running = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    expect(endSession(running)).toBe(running);

    const paused = pausePomodoro(running, 400_000);
    const ended = endSession(paused);
    expect(ended.status).toBe("configuring");
    expect(ended.focusPeriodsElapsed).toBe(0);
    expect(ended.completedFocusSessions).toBe(0);
  });

  it("restart jumps back to focus with progress fully reset", () => {
    let s = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    s = tickPomodoro(s, 1_500_000, true); // auto-starts short-break; completedFocusSessions=1
    s = pausePomodoro(s, 1_600_000); // restart is refused while running, so pause first
    const restarted = restartSession(s, 5_000_000);

    expect(restarted.status).toBe("running");
    expect(restarted.phase).toBe("focus");
    expect(restarted.focusPeriodsElapsed).toBe(0);
    expect(restarted.completedFocusSessions).toBe(0);
    expect(restarted.targetEndAt).toBe(5_000_000 + CLASSIC_PLAN.focusMs);
  });

  it("restart refused while running", () => {
    const running = startSession(createPomodoroState(CLASSIC_PLAN), 0);
    expect(restartSession(running, 0)).toBe(running);
  });
});

describe("configurePlan", () => {
  it("only applies while configuring, and clamps out-of-range values", () => {
    const configuring = createPomodoroState(CLASSIC_PLAN);
    const reconfigured = configurePlan(configuring, {
      focusMs: 999 * 60_000,
      shortBreakMs: 0,
      longBreakMs: 20 * 60_000,
      focusSessionsTarget: 99,
    });
    expect(reconfigured.plan.focusMs).toBe(180 * 60_000); // clamped to MAX_MINUTES
    expect(reconfigured.plan.shortBreakMs).toBe(1 * 60_000); // clamped to MIN_MINUTES
    expect(reconfigured.plan.focusSessionsTarget).toBe(12); // clamped to MAX_SESSIONS

    const running = startSession(configuring, 0);
    expect(configurePlan(running, DEEP_WORK_PLAN)).toBe(running); // no-op once running
  });
});

describe("stored preference resolution", () => {
  it("auto-start defaults to off for anything but the literal 'on' value", () => {
    expect(resolveStoredAutoStart(null)).toBe(false);
    expect(resolveStoredAutoStart("off")).toBe(false);
    expect(resolveStoredAutoStart("garbage")).toBe(false);
    expect(resolveStoredAutoStart("on")).toBe(true);
  });

  it("resolves named presets by id, ignoring any stale duration fields", () => {
    expect(resolveStoredPlan(JSON.stringify({ presetId: "classic" }))).toEqual({
      presetId: "classic",
      plan: CLASSIC_PLAN,
    });
    expect(resolveStoredPlan(JSON.stringify({ presetId: "deep-work" }))).toEqual({
      presetId: "deep-work",
      plan: DEEP_WORK_PLAN,
    });
  });

  it("resolves a valid custom plan", () => {
    const customPlan: PomodoroPlan = {
      focusMs: 10 * 60_000,
      shortBreakMs: 2 * 60_000,
      longBreakMs: 6 * 60_000,
      focusSessionsTarget: 5,
    };
    const stored = { presetId: "custom", ...customPlan };
    expect(resolveStoredPlan(JSON.stringify(stored))).toEqual({
      presetId: "custom",
      plan: customPlan,
    });
  });

  it("falls back to Classic for missing, malformed, or incomplete stored values", () => {
    expect(resolveStoredPlan(null)).toEqual({ presetId: "classic", plan: CLASSIC_PLAN });
    expect(resolveStoredPlan("not json")).toEqual({ presetId: "classic", plan: CLASSIC_PLAN });
    expect(resolveStoredPlan(JSON.stringify({ presetId: "custom", focusMs: 1000 }))).toEqual({
      presetId: "classic",
      plan: CLASSIC_PLAN,
    });
    expect(resolveStoredPlan(JSON.stringify({ presetId: "bogus" }))).toEqual({
      presetId: "classic",
      plan: CLASSIC_PLAN,
    });
  });
});
