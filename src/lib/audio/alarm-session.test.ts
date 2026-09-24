import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createAlarmSession } from "./alarm-session";

// No real AudioContext is needed for any of these tests — `null` exercises
// exactly the same lifecycle timing as a real context (see the "null
// AudioContext" tests below and alarm-session.ts's own `if (context)`
// guard), so every test here uses it for simplicity.
const noContext = () => null;

describe("createAlarmSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("supports the existing two-argument call shape unchanged", () => {
    const session = createAlarmSession(noContext);
    expect(() => session.start("alarm", "once")).not.toThrow();
    expect(session.isRinging()).toBe(false); // "once" already completed synchronously before 7C2.4
  });

  describe("Once", () => {
    it("fires the natural-completion callback exactly once", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("alarm", "once", onComplete);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it("fires the callback synchronously, before start() returns", () => {
      const session = createAlarmSession(noContext);
      let firedBeforeReturn = false;
      session.start("alarm", "once", () => {
        firedBeforeReturn = true;
      });
      // No fake-timer advancement at all — proves the callback already ran.
      expect(firedBeforeReturn).toBe(true);
    });

    it("completes naturally even with an unavailable AudioContext", () => {
      const session = createAlarmSession(() => null);
      const onComplete = vi.fn();
      session.start("alarm", "once", onComplete);
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(session.isRinging()).toBe(false);
    });
  });

  describe("finite durations (10s / 30s)", () => {
    it("fires the callback exactly once, at natural expiry, for 10 sec", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("alarm", "10s", onComplete);
      expect(onComplete).not.toHaveBeenCalled();
      vi.advanceTimersByTime(12_000);
      expect(onComplete).toHaveBeenCalledTimes(1);
      expect(session.isRinging()).toBe(false);
    });

    it("fires the callback exactly once, at natural expiry, for 30 sec", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("alarm", "30s", onComplete);
      vi.advanceTimersByTime(15_000);
      expect(onComplete).not.toHaveBeenCalled();
      vi.advanceTimersByTime(20_000);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });

    it("never fires again after natural completion, no matter how far timers advance", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("alarm", "10s", onComplete);
      vi.advanceTimersByTime(12_000);
      expect(onComplete).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(60_000);
      expect(onComplete).toHaveBeenCalledTimes(1);
    });
  });

  describe("Until stopped", () => {
    it("never naturally invokes the callback while ringing, however far timers advance", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("alarm", "until-stopped", onComplete);
      vi.advanceTimersByTime(10 * 60 * 1000);
      expect(onComplete).not.toHaveBeenCalled();
      expect(session.isRinging()).toBe(true);
    });
  });

  describe("explicit stop()", () => {
    it("never invokes the natural-completion callback", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("alarm", "30s", onComplete);
      session.stop();
      vi.advanceTimersByTime(60_000);
      expect(onComplete).not.toHaveBeenCalled();
    });

    it("is safe and idempotent from any state", () => {
      const session = createAlarmSession(noContext);
      expect(() => session.stop()).not.toThrow();
      expect(() => session.stop()).not.toThrow();

      const onComplete = vi.fn();
      session.start("alarm", "10s", onComplete);
      session.stop();
      expect(() => session.stop()).not.toThrow();
      expect(session.isRinging()).toBe(false);
    });
  });

  describe("Sound Off", () => {
    it("never enters the ringing lifecycle and never invokes the callback", () => {
      const session = createAlarmSession(noContext);
      const onComplete = vi.fn();
      session.start("none", "30s", onComplete);
      expect(session.isRinging()).toBe(false);
      vi.advanceTimersByTime(60_000);
      expect(onComplete).not.toHaveBeenCalled();
    });
  });

  describe("session replacement", () => {
    it("a new start() fully supersedes and stops the previous session", () => {
      const session = createAlarmSession(noContext);
      const onCompleteA = vi.fn();
      session.start("alarm", "30s", onCompleteA);
      vi.advanceTimersByTime(5_000);

      const onCompleteB = vi.fn();
      session.start("bell", "10s", onCompleteB);
      vi.advanceTimersByTime(12_000);

      expect(onCompleteA).not.toHaveBeenCalled();
      expect(onCompleteB).toHaveBeenCalledTimes(1);
    });

    it("an old session's callback can never fire after a new session has started, even well past its own would-be natural completion", () => {
      const session = createAlarmSession(noContext);
      const onCompleteA = vi.fn();
      session.start("alarm", "10s", onCompleteA);
      session.stop(); // e.g. an explicit Dismiss before natural completion

      const onCompleteB = vi.fn();
      session.start("bell", "10s", onCompleteB);

      vi.advanceTimersByTime(60_000);
      expect(onCompleteA).not.toHaveBeenCalled();
      expect(onCompleteB).toHaveBeenCalledTimes(1);
    });
  });

  describe("bridge-like sequence: Once -> Once -> finite", () => {
    it("A completes -> starts B; B completes -> starts C; C is the final active session with no replay", () => {
      const session = createAlarmSession(noContext);
      const log: string[] = [];

      session.start("alarm", "once", () => {
        log.push("A done");
        session.start("bell", "once", () => {
          log.push("B done");
          session.start("chime", "10s", () => {
            log.push("C done");
          });
        });
      });

      // A and B are both "once" and complete synchronously in the chain
      // above, entirely without any timer advancement — exactly the
      // pattern the ringing-runtime bridge's own owner-key effect produces.
      expect(log).toEqual(["A done", "B done"]);
      expect(session.isRinging()).toBe(true); // C is now ringing (10s, finite)

      vi.advanceTimersByTime(12_000);
      expect(log).toEqual(["A done", "B done", "C done"]);
      expect(session.isRinging()).toBe(false);
    });
  });
});
