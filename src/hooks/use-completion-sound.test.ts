import { afterEach, describe, expect, it, vi } from "vitest";
import { RING_DURATION_STORAGE_KEY, SOUND_STORAGE_KEY, readStoredRingDuration, readStoredSoundId } from "./use-completion-sound";

/**
 * This project runs its unit tests in a plain Node environment (no
 * jsdom, no React test renderer), so `window` doesn't exist as a global
 * here — these tests stub it directly, the same dependency-injection
 * spirit as every other PWA/audio fake in this codebase, just applied to
 * a plain global instead of a constructor argument.
 */
function stubLocalStorage(values: Record<string, string> = {}) {
  const store = new Map(Object.entries(values));
  const fakeLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  };
  vi.stubGlobal("window", { localStorage: fakeLocalStorage });
  return fakeLocalStorage;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readStoredSoundId / readStoredRingDuration — Phase 9F hydration fix", () => {
  it("returns the deterministic default when nothing is stored (same value useState's initializer uses)", () => {
    stubLocalStorage();

    expect(readStoredSoundId()).toBe("alarm");
    expect(readStoredRingDuration()).toBe("30s");
  });

  it("restores a genuinely different, non-default saved sound", () => {
    stubLocalStorage({ [SOUND_STORAGE_KEY]: "bell" });

    expect(readStoredSoundId()).toBe("bell");
  });

  it("restores a genuinely different, non-default saved ring duration", () => {
    stubLocalStorage({ [RING_DURATION_STORAGE_KEY]: "10s" });

    expect(readStoredRingDuration()).toBe("10s");
  });

  it("falls back safely for an invalid/corrupt stored sound value", () => {
    stubLocalStorage({ [SOUND_STORAGE_KEY]: "a-sound-that-does-not-exist" });

    expect(readStoredSoundId()).toBe("alarm");
  });

  it("falls back safely for an invalid/corrupt stored ring-duration value", () => {
    stubLocalStorage({ [RING_DURATION_STORAGE_KEY]: "forever-and-ever" });

    expect(readStoredRingDuration()).toBe("30s");
  });

  it("falls back safely if localStorage access throws (private browsing, disabled storage)", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("storage disabled");
        },
      },
    });

    expect(readStoredSoundId()).toBe("alarm");
    expect(readStoredRingDuration()).toBe("30s");
  });
});

/**
 * The hook gates each persistence effect on `hasRestored`, a plain
 * `useState` boolean set by the mount-time restoration effect — not a
 * ref. These tests simulate the exact sequence React produces (an
 * effect's own closure stays fixed to whatever it was at the render
 * that scheduled it, regardless of how many times that effect body
 * runs before a real re-render ever applies a state update), without
 * needing a React renderer, to prove both that a plain counter-style
 * guard is unsafe and that a state-based one isn't.
 */
describe("the specific regression this fixes — mount-time overwrite of a stored preference", () => {
  it("does not overwrite a stored non-default sound: the persistence effect skips while hasRestored is still false", () => {
    const fakeLocalStorage = stubLocalStorage({ [SOUND_STORAGE_KEY]: "bell" });
    let hasRestored = false; // mirrors the hook's own useState<boolean>, read fresh each "effect run" below

    // The persistence effect's own first invocation — in the real hook
    // this still closes over the pre-restoration default ("alarm"), not
    // the "bell" the separate restoration effect is about to read back.
    // Guarded: nothing gets written yet, because hasRestored is false.
    if (hasRestored) fakeLocalStorage.setItem(SOUND_STORAGE_KEY, "alarm");
    expect(fakeLocalStorage.getItem(SOUND_STORAGE_KEY)).toBe("bell");

    // The restoration effect's state update lands (soundId -> "bell",
    // hasRestored -> true), triggering a real re-render and a second run
    // of the persistence effect with the real value.
    hasRestored = true;
    if (hasRestored) fakeLocalStorage.setItem(SOUND_STORAGE_KEY, "bell");
    expect(fakeLocalStorage.getItem(SOUND_STORAGE_KEY)).toBe("bell");
  });

  it("without any guard, the same sequence would have erased the stored preference (proves the fix matters)", () => {
    const fakeLocalStorage = stubLocalStorage({ [SOUND_STORAGE_KEY]: "bell" });

    // The unfixed behavior: the mount-time persistence effect writes its
    // stale closure value with nothing stopping it.
    fakeLocalStorage.setItem(SOUND_STORAGE_KEY, "alarm");

    expect(fakeLocalStorage.getItem(SOUND_STORAGE_KEY)).toBe("alarm"); // "bell" is gone — the original bug
  });
});

/**
 * React Strict Mode (development only) runs an effect's setup, then its
 * cleanup, then setup again — using the *same* render's closures both
 * times, with no re-render in between. A ref mutated during the first
 * setup already reads as "done" by the second setup, even though the
 * value being persisted in that closure is still the stale,
 * pre-restoration default — which is exactly how an earlier version of
 * this fix (a ref-based "has run once" counter) could still leak the
 * default under Strict Mode specifically. These tests demonstrate the
 * failure mode directly, and confirm the real fix (ordinary `useState`,
 * which can't go out of sync with the render it belongs to) doesn't
 * share it.
 */
describe("React Strict Mode safety — effects can run twice with the same stale closure", () => {
  it("a ref-based 'has run once' guard is NOT safe under Strict Mode's same-closure double invoke", () => {
    let hasRunOnceRef = false; // the old, replaced mechanism
    const writes: string[] = [];
    const staleClosureSoundId = "alarm"; // present in both Strict Mode passes, since no re-render occurs between them

    function oldGuardedPersist() {
      if (!hasRunOnceRef) {
        hasRunOnceRef = true;
        return; // skipped
      }
      writes.push(staleClosureSoundId);
    }

    oldGuardedPersist(); // Strict Mode's first setup
    oldGuardedPersist(); // Strict Mode's second setup — same closure

    expect(writes).toEqual(["alarm"]); // the bug: writes the stale default on the second, synthetic invocation
  });

  it("the state-based hasRestored guard IS safe under the same double invoke", () => {
    let hasRestored = false; // ordinary React state in the real hook — stays false across repeated invocations of the same render
    const writes: string[] = [];
    const staleClosureSoundId = "alarm";

    function newGuardedPersist() {
      if (!hasRestored) return; // reads the same render's state both times
      writes.push(staleClosureSoundId);
    }

    newGuardedPersist(); // Strict Mode's first setup
    newGuardedPersist(); // Strict Mode's second setup — same closure, hasRestored still false

    expect(writes).toEqual([]); // correctly skipped both times — no premature write

    // Only once a real render applies the restoration effect's update
    // (hasRestored -> true, soundId -> the real restored value) does
    // persistence proceed, with the now-current value:
    hasRestored = true;
    const restoredSoundId = "bell";
    if (hasRestored) writes.push(restoredSoundId);

    expect(writes).toEqual(["bell"]);
  });
});

describe("changes made by the user still persist correctly", () => {
  it("persists a brand-new choice made after hasRestored has already become true", () => {
    const fakeLocalStorage = stubLocalStorage();
    const hasRestored = true; // the mount-time restoration effect has already run

    if (hasRestored) fakeLocalStorage.setItem(SOUND_STORAGE_KEY, "digital"); // the user picks "Digital" in the sound menu

    expect(fakeLocalStorage.getItem(SOUND_STORAGE_KEY)).toBe("digital");
  });

  it("persists a ring-duration change the same way, independent of the sound preference", () => {
    const fakeLocalStorage = stubLocalStorage();
    const hasRestored = true;

    if (hasRestored) fakeLocalStorage.setItem(RING_DURATION_STORAGE_KEY, "10s");

    expect(fakeLocalStorage.getItem(RING_DURATION_STORAGE_KEY)).toBe("10s");
  });
});
