import { afterEach, describe, expect, it, vi } from "vitest";

// This store holds module-level singleton state (by design — see the
// module's own doc comment), so each test needs a genuinely fresh module
// instance: `vi.resetModules()` + a dynamic `import()` per test, the same
// pattern `use-alarm-audio-bridge.test.ts` already established for the
// calendar-alarm audio singleton. `useActiveOccurrenceKeys` itself (the
// React hook) is deliberately not exercised here — this codebase has no
// component-testing dependency; only the plain, framework-independent
// `publishActiveOccurrenceKeys`/`getActiveOccurrenceKeysSnapshot`/
// `subscribeToActiveOccurrenceKeys` exports are unit-tested directly.

afterEach(() => {
  vi.resetModules();
});

describe("use-active-occurrence-keys store", () => {
  it("starts with an empty snapshot", async () => {
    const { getActiveOccurrenceKeysSnapshot } = await import("./use-active-occurrence-keys");
    expect(getActiveOccurrenceKeysSnapshot().size).toBe(0);
  });

  it("publishing a key updates the snapshot to contain it", async () => {
    const { publishActiveOccurrenceKeys, getActiveOccurrenceKeysSnapshot } = await import("./use-active-occurrence-keys");
    publishActiveOccurrenceKeys(new Set(["a:1"]));
    expect(getActiveOccurrenceKeysSnapshot().has("a:1")).toBe(true);
    expect(getActiveOccurrenceKeysSnapshot().size).toBe(1);
  });

  it("publishing an unchanged membership does not notify subscribers", async () => {
    const { publishActiveOccurrenceKeys, subscribeToActiveOccurrenceKeys } = await import("./use-active-occurrence-keys");
    publishActiveOccurrenceKeys(new Set(["a:1"]));

    const listener = vi.fn();
    subscribeToActiveOccurrenceKeys(listener);
    publishActiveOccurrenceKeys(new Set(["a:1"])); // same membership, new Set instance

    expect(listener).not.toHaveBeenCalled();
  });

  it("publishing a genuinely new membership notifies subscribers exactly once", async () => {
    const { publishActiveOccurrenceKeys, subscribeToActiveOccurrenceKeys } = await import("./use-active-occurrence-keys");
    const listener = vi.fn();
    subscribeToActiveOccurrenceKeys(listener);

    publishActiveOccurrenceKeys(new Set(["a:1", "b:2"]));

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("publishing the same membership in a different insertion order does not notify subscribers", async () => {
    const { publishActiveOccurrenceKeys, subscribeToActiveOccurrenceKeys } = await import("./use-active-occurrence-keys");
    publishActiveOccurrenceKeys(new Set(["a:1", "b:2"]));

    const listener = vi.fn();
    subscribeToActiveOccurrenceKeys(listener);
    publishActiveOccurrenceKeys(new Set(["b:2", "a:1"])); // same two keys, reversed insertion order

    expect(listener).not.toHaveBeenCalled();
  });

  it("removing a key from the published set is a meaningful update", async () => {
    const { publishActiveOccurrenceKeys, subscribeToActiveOccurrenceKeys, getActiveOccurrenceKeysSnapshot } = await import(
      "./use-active-occurrence-keys"
    );
    publishActiveOccurrenceKeys(new Set(["a:1", "b:2"]));

    const listener = vi.fn();
    subscribeToActiveOccurrenceKeys(listener);
    publishActiveOccurrenceKeys(new Set(["b:2"])); // "a:1" removed (e.g. Dismissed)

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getActiveOccurrenceKeysSnapshot().has("a:1")).toBe(false);
    expect(getActiveOccurrenceKeysSnapshot().has("b:2")).toBe(true);
  });

  it("clearing to empty (e.g. Dismiss All) is a meaningful update", async () => {
    const { publishActiveOccurrenceKeys, subscribeToActiveOccurrenceKeys, getActiveOccurrenceKeysSnapshot } = await import(
      "./use-active-occurrence-keys"
    );
    publishActiveOccurrenceKeys(new Set(["a:1", "b:2"]));

    const listener = vi.fn();
    subscribeToActiveOccurrenceKeys(listener);
    publishActiveOccurrenceKeys(new Set());

    expect(listener).toHaveBeenCalledTimes(1);
    expect(getActiveOccurrenceKeysSnapshot().size).toBe(0);
  });

  it("an unsubscribed listener is never notified again", async () => {
    const { publishActiveOccurrenceKeys, subscribeToActiveOccurrenceKeys } = await import("./use-active-occurrence-keys");
    const listener = vi.fn();
    const unsubscribe = subscribeToActiveOccurrenceKeys(listener);
    unsubscribe();

    publishActiveOccurrenceKeys(new Set(["a:1"]));

    expect(listener).not.toHaveBeenCalled();
  });

  it("a consumer mutating a previously-read snapshot cannot corrupt the store's own subsequent state", async () => {
    const { publishActiveOccurrenceKeys, getActiveOccurrenceKeysSnapshot } = await import("./use-active-occurrence-keys");
    publishActiveOccurrenceKeys(new Set(["a:1"]));

    const snapshot = getActiveOccurrenceKeysSnapshot();
    // Simulates a misbehaving consumer bypassing the ReadonlySet type via a
    // cast — the type system is the primary guard (matching this
    // codebase's uniform, established ReadonlySet convention elsewhere,
    // e.g. RingingCoordinatorState.audioAttemptedKeys), but the store's own
    // next legitimate publish must still be unaffected regardless.
    (snapshot as Set<string>).add("intruder:999");

    publishActiveOccurrenceKeys(new Set(["b:2"]));

    expect(getActiveOccurrenceKeysSnapshot().has("intruder:999")).toBe(false);
    expect(getActiveOccurrenceKeysSnapshot().has("a:1")).toBe(false);
    expect(getActiveOccurrenceKeysSnapshot().has("b:2")).toBe(true);
  });
});
