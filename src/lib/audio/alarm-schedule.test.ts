import { describe, expect, it } from "vitest";
import {
  DEFAULT_RING_DURATION,
  recordPlay,
  resolveStoredRingDuration,
  RING_DURATIONS,
  shouldPlayAgain,
  startAlarm,
  stopAlarm,
} from "./alarm-schedule";

describe("resolveStoredRingDuration", () => {
  it("defaults to 30 sec when nothing is stored", () => {
    expect(resolveStoredRingDuration(null)).toBe("30s");
    expect(DEFAULT_RING_DURATION).toBe("30s");
  });

  it("passes through each valid stored value unchanged", () => {
    for (const duration of RING_DURATIONS) {
      expect(resolveStoredRingDuration(duration.id)).toBe(duration.id);
    }
  });

  it("falls back to the default for an invalid/corrupt stored value", () => {
    expect(resolveStoredRingDuration("")).toBe("30s");
    expect(resolveStoredRingDuration("forever")).toBe("30s");
    expect(resolveStoredRingDuration("60s")).toBe("30s");
  });
});

describe("alarm scheduling — Once", () => {
  it("schedules exactly one playback and then stops", () => {
    let state = startAlarm("once", 0);
    expect(shouldPlayAgain(state, 0)).toBe(true); // nothing played yet

    state = recordPlay(state);
    expect(state.playCount).toBe(1);
    expect(shouldPlayAgain(state, 0)).toBe(false); // already played its one repetition
  });
});

describe("alarm scheduling — finite durations (10s / 30s)", () => {
  it("keeps allowing repetitions until the duration has elapsed, then stops", () => {
    let state = startAlarm("10s", 0);

    state = recordPlay(state);
    expect(shouldPlayAgain(state, 0)).toBe(true);

    state = recordPlay(state);
    expect(shouldPlayAgain(state, 9_000)).toBe(true); // still within ~10s

    state = recordPlay(state);
    expect(shouldPlayAgain(state, 10_500)).toBe(false); // past the limit
  });

  it("uses a 30s limit for the 30s option, independent of the 10s option", () => {
    let state = startAlarm("30s", 0);
    state = recordPlay(state);
    expect(shouldPlayAgain(state, 25_000)).toBe(true);

    state = recordPlay(state);
    expect(shouldPlayAgain(state, 31_000)).toBe(false);
  });

  it("a full finite session terminates after a bounded number of repetitions", () => {
    // Simulates the actual session loop (play, record, decide, repeat) with
    // a fixed 1.5s interval, without any real timers — this is what
    // guarantees "10 sec" can't accidentally run forever.
    const REPEAT_INTERVAL_MS = 1500;
    let state = startAlarm("10s", 0);
    let now = 0;
    let plays = 0;

    do {
      state = recordPlay(state);
      plays += 1;
      now += REPEAT_INTERVAL_MS;
    } while (shouldPlayAgain(state, now) && plays < 1000); // guard against a real infinite loop in the test itself

    expect(plays).toBeLessThan(20);
    expect(plays).toBeGreaterThan(0);
  });
});

describe("alarm scheduling — Until stopped", () => {
  it("keeps allowing repetitions indefinitely while ringing", () => {
    let state = startAlarm("until-stopped", 0);
    for (const elapsed of [0, 10_000, 60_000, 3_600_000]) {
      state = recordPlay(state);
      expect(shouldPlayAgain(state, elapsed)).toBe(true);
    }
  });

  it("stops only once explicitly stopped, and never plays again after that", () => {
    let state = startAlarm("until-stopped", 0);
    state = recordPlay(state);
    expect(shouldPlayAgain(state, 5_000)).toBe(true);

    state = stopAlarm(state);
    expect(state.status).toBe("stopped");
    expect(shouldPlayAgain(state, 5_001)).toBe(false);
    expect(shouldPlayAgain(state, 999_999)).toBe(false);
  });
});

describe("alarm scheduling — stop is safe from any state", () => {
  it("stopping an idle or already-stopped alarm is a no-op, not an error", () => {
    const idle: ReturnType<typeof startAlarm> = { status: "idle", ringDuration: "30s", playCount: 0, startedAt: null };
    expect(stopAlarm(idle)).toBe(idle);

    const stopped = stopAlarm(startAlarm("30s", 0));
    expect(stopAlarm(stopped)).toBe(stopped);
  });

  it("a second startAlarm call represents a fresh session, not a stacked one", () => {
    // The pure state alone can't prevent two concurrent *timers* (that's
    // alarm-session.ts's job, by always stopping before starting) — but it
    // does guarantee a new start always resets play count and timing,
    // so a stacked call can never inherit stale progress.
    let state = startAlarm("10s", 0);
    state = recordPlay(state);
    expect(state.playCount).toBe(1);

    const restarted = startAlarm("10s", 20_000);
    expect(restarted.playCount).toBe(0);
    expect(restarted.startedAt).toBe(20_000);
  });
});
