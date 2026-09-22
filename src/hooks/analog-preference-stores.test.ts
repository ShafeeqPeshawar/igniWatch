import { describe, expect, it } from "vitest";
import { stopwatchAnalogAccentStore, STOPWATCH_ANALOG_ACCENT_STORAGE_KEY } from "./use-stopwatch-analog-accent";
import { stopwatchAnalogFaceStore, STOPWATCH_ANALOG_FACE_STORAGE_KEY } from "./use-stopwatch-analog-face";
import { worldClockAnalogAccentStore, WORLD_CLOCK_ANALOG_ACCENT_STORAGE_KEY } from "./use-world-clock-analog-accent";
import { worldClockAnalogFaceStore, WORLD_CLOCK_ANALOG_FACE_STORAGE_KEY } from "./use-world-clock-analog-face";

// Deterministic server snapshots. These are the exact tests that would
// have caught the Phase 6D hydration bugs before they ever reached a real
// browser (see docs/ARCHITECTURE.md, Phase 6D3.1/6D4.1) — each snapshot
// must return the fixed default unconditionally, never reading storage,
// so the server render and the client's first/hydrating render always
// match by construction regardless of what's actually stored.
describe("analog preference server snapshots", () => {
  it("Stopwatch face server snapshot is always precision", () => {
    expect(stopwatchAnalogFaceStore.getServerSnapshot()).toBe("precision");
  });

  it("Stopwatch accent server snapshot is always ember", () => {
    expect(stopwatchAnalogAccentStore.getServerSnapshot()).toBe("ember");
  });

  it("World Clock face server snapshot is always precision", () => {
    expect(worldClockAnalogFaceStore.getServerSnapshot()).toBe("precision");
  });

  it("World Clock accent server snapshot is always ember", () => {
    expect(worldClockAnalogAccentStore.getServerSnapshot()).toBe("ember");
  });

  it("Stopwatch face server snapshot is unaffected by a committed value", () => {
    stopwatchAnalogFaceStore.commit("classic");
    expect(stopwatchAnalogFaceStore.getServerSnapshot()).toBe("precision");
    expect(stopwatchAnalogFaceStore.getSnapshot()).toBe("classic");
    // Restore, so this test has no order dependency on the ones below.
    stopwatchAnalogFaceStore.commit("precision");
  });
});

// Each store is created by its own createPersistedPreferenceStore() call
// (see persisted-preference-store.ts), giving it its own closed-over
// cache and listener set — independence here is a structural property of
// the factory, not something these tests merely happen to observe.
describe("analog preference store independence", () => {
  it("changing Stopwatch face does not change World Clock face", () => {
    worldClockAnalogFaceStore.commit("precision");
    stopwatchAnalogFaceStore.commit("minimal");

    expect(stopwatchAnalogFaceStore.getSnapshot()).toBe("minimal");
    expect(worldClockAnalogFaceStore.getSnapshot()).toBe("precision");

    stopwatchAnalogFaceStore.commit("precision");
  });

  it("changing World Clock face does not change Stopwatch face", () => {
    stopwatchAnalogFaceStore.commit("precision");
    worldClockAnalogFaceStore.commit("classic");

    expect(worldClockAnalogFaceStore.getSnapshot()).toBe("classic");
    expect(stopwatchAnalogFaceStore.getSnapshot()).toBe("precision");

    worldClockAnalogFaceStore.commit("precision");
  });

  it("changing Stopwatch accent does not change World Clock accent", () => {
    worldClockAnalogAccentStore.commit("ember");
    stopwatchAnalogAccentStore.commit("emerald");

    expect(stopwatchAnalogAccentStore.getSnapshot()).toBe("emerald");
    expect(worldClockAnalogAccentStore.getSnapshot()).toBe("ember");

    stopwatchAnalogAccentStore.commit("ember");
  });

  it("changing World Clock accent does not change Stopwatch accent", () => {
    stopwatchAnalogAccentStore.commit("ember");
    worldClockAnalogAccentStore.commit("graphite");

    expect(worldClockAnalogAccentStore.getSnapshot()).toBe("graphite");
    expect(stopwatchAnalogAccentStore.getSnapshot()).toBe("ember");

    worldClockAnalogAccentStore.commit("ember");
  });

  it("changing a face preference does not mutate that tool's accent preference", () => {
    stopwatchAnalogAccentStore.commit("precision-blue");
    stopwatchAnalogFaceStore.commit("classic");

    expect(stopwatchAnalogFaceStore.getSnapshot()).toBe("classic");
    expect(stopwatchAnalogAccentStore.getSnapshot()).toBe("precision-blue");

    stopwatchAnalogFaceStore.commit("precision");
    stopwatchAnalogAccentStore.commit("ember");
  });

  it("changing an accent preference does not mutate that tool's face preference", () => {
    worldClockAnalogFaceStore.commit("minimal");
    worldClockAnalogAccentStore.commit("emerald");

    expect(worldClockAnalogAccentStore.getSnapshot()).toBe("emerald");
    expect(worldClockAnalogFaceStore.getSnapshot()).toBe("minimal");

    worldClockAnalogFaceStore.commit("precision");
    worldClockAnalogAccentStore.commit("ember");
  });
});

// Four intentionally independent keys (see docs/ARCHITECTURE.md, Phase
// 6E2) — no shared `igniwatch-analog-accent` cross-tool key exists.
describe("analog preference storage keys", () => {
  it("are all distinct", () => {
    const keys = [
      STOPWATCH_ANALOG_FACE_STORAGE_KEY,
      STOPWATCH_ANALOG_ACCENT_STORAGE_KEY,
      WORLD_CLOCK_ANALOG_FACE_STORAGE_KEY,
      WORLD_CLOCK_ANALOG_ACCENT_STORAGE_KEY,
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("are namespaced per tool, not shared across Stopwatch and World Clock", () => {
    expect(STOPWATCH_ANALOG_FACE_STORAGE_KEY).toBe("igniwatch-stopwatch-analog-face");
    expect(STOPWATCH_ANALOG_ACCENT_STORAGE_KEY).toBe("igniwatch-stopwatch-analog-accent");
    expect(WORLD_CLOCK_ANALOG_FACE_STORAGE_KEY).toBe("igniwatch-world-clock-analog-face");
    expect(WORLD_CLOCK_ANALOG_ACCENT_STORAGE_KEY).toBe("igniwatch-world-clock-analog-accent");
  });
});
