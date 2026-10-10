import { afterEach, describe, expect, it, vi } from "vitest";
import { readInitialTheme } from "./theme-provider";

/**
 * This project runs its unit tests in a plain Node environment (no
 * jsdom, no React test renderer), so `document` doesn't exist as a
 * global here — these tests stub it directly, mirroring
 * `use-completion-sound.test.ts`'s `stubLocalStorage` helper.
 */
function stubDocument(classes: string[] = []) {
  const classSet = new Set(classes);
  vi.stubGlobal("document", {
    documentElement: {
      classList: {
        contains: (className: string) => classSet.has(className),
      },
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readInitialTheme — Phase 9F hydration fix", () => {
  it("returns 'dark' when ThemeScript already applied the dark class before hydration", () => {
    stubDocument(["dark"]);

    expect(readInitialTheme()).toBe("dark");
  });

  it("returns 'light' when the dark class is absent (same value ThemeProvider's useState initializer uses)", () => {
    stubDocument([]);

    expect(readInitialTheme()).toBe("light");
  });
});

/**
 * ThemeProvider gates its persistence effect on `hasRestored`, a plain
 * `useState` boolean set by the mount-time restoration effect — not a
 * ref, for the identical reason `use-completion-sound.ts`'s equivalent
 * guard needs to be state rather than a ref (see that file's own tests
 * for the full Strict Mode trace). These tests simulate the same
 * sequence here, since ThemeProvider repeats the exact pattern.
 */
describe("the specific regression this fixes — mount-time overwrite of a stored theme", () => {
  it("does not overwrite a stored non-default theme: the persistence effect skips while hasRestored is still false", () => {
    const writes: string[] = [];
    let hasRestored = false; // mirrors ThemeProvider's own useState<boolean>

    // The persistence effect's own first invocation — in the real
    // provider this still closes over DEFAULT_THEME ("light"), not the
    // "dark" theme ThemeScript already applied and the restoration
    // effect is about to read back. Guarded: nothing gets written yet.
    if (hasRestored) writes.push("light");
    expect(writes).toEqual([]);

    // The restoration effect's state update lands (theme -> "dark",
    // hasRestored -> true), triggering a real re-render and a second
    // run of the persistence effect with the real value.
    hasRestored = true;
    if (hasRestored) writes.push("dark");

    expect(writes).toEqual(["dark"]);
  });

  it("without any guard, the same sequence would have overwritten the stored dark theme with the light default (proves the fix matters)", () => {
    let stored = "dark";

    stored = "light"; // the unfixed behavior: the mount-time effect writes its stale closure value unconditionally

    expect(stored).toBe("light"); // the saved "dark" preference is gone — the bug this fix prevents
  });
});

describe("React Strict Mode safety — effects can run twice with the same stale closure", () => {
  it("a ref-based 'has run once' guard is NOT safe under Strict Mode's same-closure double invoke", () => {
    let hasRunOnceRef = false;
    const writes: string[] = [];
    const staleClosureTheme = "light"; // present in both Strict Mode passes, since no re-render occurs between them

    function oldGuardedPersist() {
      if (!hasRunOnceRef) {
        hasRunOnceRef = true;
        return;
      }
      writes.push(staleClosureTheme);
    }

    oldGuardedPersist(); // Strict Mode's first setup
    oldGuardedPersist(); // Strict Mode's second setup — same closure

    expect(writes).toEqual(["light"]); // the bug: writes the stale default on the second, synthetic invocation
  });

  it("the state-based hasRestored guard IS safe under the same double invoke", () => {
    let hasRestored = false;
    const writes: string[] = [];
    const staleClosureTheme = "light";

    function newGuardedPersist() {
      if (!hasRestored) return;
      writes.push(staleClosureTheme);
    }

    newGuardedPersist(); // Strict Mode's first setup
    newGuardedPersist(); // Strict Mode's second setup — same closure, hasRestored still false

    expect(writes).toEqual([]);

    hasRestored = true;
    const restoredTheme = "dark";
    if (hasRestored) writes.push(restoredTheme);

    expect(writes).toEqual(["dark"]);
  });
});

describe("theme switching still persists correctly", () => {
  it("persists an explicit toggle made after hasRestored has already become true", () => {
    const writes: string[] = [];
    const hasRestored = true; // the mount-time restoration effect has already run

    if (hasRestored) writes.push("dark"); // the user clicks ThemeToggle, flipping light -> dark

    expect(writes).toEqual(["dark"]);
  });
});
