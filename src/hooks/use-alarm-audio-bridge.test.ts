import { afterEach, describe, expect, it, vi } from "vitest";

// `primeAlarmAudio`/`getAlarmAudioSession` hold module-level singleton
// state (by design — see the module's own doc comment), so each test needs
// a genuinely fresh module instance: `vi.resetModules()` + a dynamic
// `import()` per test, rather than one static top-level import shared
// across the whole file. `useAlarmAudioBridge` itself (the React hook) is
// deliberately not exercised here — this codebase has no component-testing
// dependency (see CLAUDE.md); only these two plain, framework-independent
// functions are unit-tested directly.

function stubAudioContext() {
  let constructedCount = 0;
  let resumeCallCount = 0;

  class FakeAudioContext {
    state: "suspended" | "running" = "suspended";
    constructor() {
      constructedCount++;
    }
    resume() {
      resumeCallCount++;
      return Promise.resolve();
    }
  }

  vi.stubGlobal("window", { AudioContext: FakeAudioContext });

  return {
    getConstructedCount: () => constructedCount,
    getResumeCallCount: () => resumeCallCount,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("primeAlarmAudio (SSR / no window)", () => {
  it("never throws and never constructs an AudioContext when window is unavailable", async () => {
    const { primeAlarmAudio } = await import("./use-alarm-audio-bridge");
    expect(() => primeAlarmAudio()).not.toThrow();
  });
});

describe("primeAlarmAudio (browser)", () => {
  it("does not construct an AudioContext merely from importing the module", async () => {
    const { getConstructedCount } = stubAudioContext();
    await import("./use-alarm-audio-bridge");
    expect(getConstructedCount()).toBe(0);
  });

  it("constructs exactly one AudioContext across repeated priming calls", async () => {
    const { getConstructedCount } = stubAudioContext();
    const { primeAlarmAudio } = await import("./use-alarm-audio-bridge");

    primeAlarmAudio();
    primeAlarmAudio();
    primeAlarmAudio();

    expect(getConstructedCount()).toBe(1);
  });

  it("attempts resume() on a suspended context", async () => {
    const { getResumeCallCount } = stubAudioContext();
    const { primeAlarmAudio } = await import("./use-alarm-audio-bridge");

    primeAlarmAudio();

    expect(getResumeCallCount()).toBe(1);
  });

  it("never throws even if the AudioContext constructor throws", async () => {
    class ThrowingAudioContext {
      constructor() {
        throw new Error("construction blocked");
      }
    }
    vi.stubGlobal("window", { AudioContext: ThrowingAudioContext });
    const { primeAlarmAudio } = await import("./use-alarm-audio-bridge");

    expect(() => primeAlarmAudio()).not.toThrow();
  });

  it("never throws even if resume() rejects", async () => {
    class RejectingAudioContext {
      state = "suspended" as const;
      resume() {
        return Promise.reject(new Error("resume blocked"));
      }
    }
    vi.stubGlobal("window", { AudioContext: RejectingAudioContext });
    const { primeAlarmAudio } = await import("./use-alarm-audio-bridge");

    expect(() => primeAlarmAudio()).not.toThrow();
  });
});

describe("getAlarmAudioSession", () => {
  it("reuses the same calendar-alarm session instance across calls", async () => {
    const { getAlarmAudioSession } = await import("./use-alarm-audio-bridge");
    const first = getAlarmAudioSession();
    const second = getAlarmAudioSession();
    expect(first).toBe(second);
  });
});

// Phase 7D.4 fix — the "has a usable AudioContext been constructed yet"
// readiness signal `useAlarmAudioBridge`/`usePrimeAlarmAudioOnFirstGesture`
// both subscribe to. `isAudioContextReady`/a listener-subscribe test are
// the only genuinely new PURE logic this fix introduces — the React
// hooks' own retry/listener-attach behavior (whether a readiness change
// actually re-triggers `session.start()` for the correct still-current
// owner, and the window-listener attach/detach lifecycle) cannot be
// meaningfully unit-tested without rendering `useAlarmAudioBridge`/
// `usePrimeAlarmAudioOnFirstGesture` — both React effects — which this
// codebase's standing no-component-testing-dependency policy (see
// CLAUDE.md) deliberately avoids; that behavior is verified by direct
// code-structure review (see both hooks' own doc comments) and by human
// browser retesting instead, exactly like this file's own pre-existing
// "Once's synchronous natural-completion callback" ordering claim was
// verified the same way, never by a direct unit test.
describe("isAudioContextReady (Phase 7D.4)", () => {
  it("1. starts false when no AudioContext has ever been constructed", async () => {
    const { isAudioContextReady } = await import("./use-alarm-audio-bridge");
    expect(isAudioContextReady()).toBe(false);
  });

  it("stays false merely from calling getAlarmAudioSession (no priming occurred)", async () => {
    const { isAudioContextReady, getAlarmAudioSession } = await import("./use-alarm-audio-bridge");
    getAlarmAudioSession();
    expect(isAudioContextReady()).toBe(false);
  });

  it("2. a successful first prime transitions readiness to true", async () => {
    stubAudioContext();
    const { isAudioContextReady, primeAlarmAudio } = await import("./use-alarm-audio-bridge");
    expect(isAudioContextReady()).toBe(false);
    primeAlarmAudio();
    expect(isAudioContextReady()).toBe(true);
  });

  it("3. repeated successful primes do not produce repeated readiness notifications", async () => {
    stubAudioContext();
    const { primeAlarmAudio, subscribeToAudioContextReady } = await import("./use-alarm-audio-bridge");
    let notifyCount = 0;
    const unsubscribe = subscribeToAudioContextReady(() => {
      notifyCount++;
    });

    primeAlarmAudio();
    primeAlarmAudio();
    primeAlarmAudio();

    expect(notifyCount).toBe(1);
    unsubscribe();
  });

  it("4a. an unsupported browser (no AudioContext constructor) never transitions readiness", async () => {
    const { isAudioContextReady, primeAlarmAudio } = await import("./use-alarm-audio-bridge");
    primeAlarmAudio();
    expect(isAudioContextReady()).toBe(false);
  });

  it("4b. a throwing AudioContext constructor never transitions readiness", async () => {
    class ThrowingAudioContext {
      constructor() {
        throw new Error("construction blocked");
      }
    }
    vi.stubGlobal("window", { AudioContext: ThrowingAudioContext });
    const { isAudioContextReady, primeAlarmAudio } = await import("./use-alarm-audio-bridge");

    primeAlarmAudio();

    expect(isAudioContextReady()).toBe(false);
  });

  it("11. existing repeated-priming behavior is unaffected — still constructs exactly one AudioContext", async () => {
    const { getConstructedCount } = stubAudioContext();
    const { primeAlarmAudio } = await import("./use-alarm-audio-bridge");

    primeAlarmAudio();
    primeAlarmAudio();
    primeAlarmAudio();

    expect(getConstructedCount()).toBe(1);
  });

  it("unsubscribing stops further readiness notifications", async () => {
    stubAudioContext();
    const { primeAlarmAudio, subscribeToAudioContextReady } = await import("./use-alarm-audio-bridge");
    let notifyCount = 0;
    const unsubscribe = subscribeToAudioContextReady(() => {
      notifyCount++;
    });
    unsubscribe();

    primeAlarmAudio();

    expect(notifyCount).toBe(0);
  });
});

// `attemptResumeIfSuspended` (Phase 7C2.5 hardening) — the bridge's
// best-effort re-resume of a possibly browser-re-suspended AudioContext,
// called immediately before starting an owner's audio session. It is a
// pure function of its argument (never reads/writes this module's own
// singleton state), so it's tested directly against small fake
// AudioContext-shaped objects rather than through `vi.stubGlobal("window")`.
describe("attemptResumeIfSuspended", () => {
  function fakeContext(state: "suspended" | "running", resumeImpl?: () => Promise<void>) {
    let resumeCallCount = 0;
    const context = {
      state,
      resume: () => {
        resumeCallCount++;
        return (resumeImpl ?? (() => Promise.resolve()))();
      },
    };
    return { context: context as unknown as AudioContext, getResumeCallCount: () => resumeCallCount };
  }

  it("attempts resume() when the context is suspended", async () => {
    const { attemptResumeIfSuspended } = await import("./use-alarm-audio-bridge");
    const { context, getResumeCallCount } = fakeContext("suspended");

    attemptResumeIfSuspended(context);

    expect(getResumeCallCount()).toBe(1);
  });

  it("does not attempt resume() when the context is already running", async () => {
    const { attemptResumeIfSuspended } = await import("./use-alarm-audio-bridge");
    const { context, getResumeCallCount } = fakeContext("running");

    attemptResumeIfSuspended(context);

    expect(getResumeCallCount()).toBe(0);
  });

  it("is a safe no-op for a null context", async () => {
    const { attemptResumeIfSuspended } = await import("./use-alarm-audio-bridge");
    expect(() => attemptResumeIfSuspended(null)).not.toThrow();
  });

  it("never throws synchronously, and a rejection never escapes as an unhandled rejection", async () => {
    const { attemptResumeIfSuspended } = await import("./use-alarm-audio-bridge");
    const { context } = fakeContext("suspended", () => Promise.reject(new Error("resume blocked")));

    expect(() => attemptResumeIfSuspended(context)).not.toThrow();
    // Flush the microtask queue — if the rejection weren't caught internally,
    // this would surface as an unhandled rejection failing the test run.
    await Promise.resolve();
    await Promise.resolve();
  });

  it("returns synchronously (not a Promise) — the caller is never blocked waiting on it", async () => {
    const { attemptResumeIfSuspended } = await import("./use-alarm-audio-bridge");
    const { context } = fakeContext("suspended");
    expect(attemptResumeIfSuspended(context)).toBeUndefined();
  });
});
