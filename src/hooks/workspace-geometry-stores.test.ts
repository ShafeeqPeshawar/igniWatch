import { describe, expect, it } from "vitest";
import {
  DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG,
  DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL,
} from "@/lib/workspace/workspace-geometry";
import {
  stopwatchWorkspaceAnalogStore,
  stopwatchWorkspaceDigitalStore,
  STOPWATCH_WORKSPACE_ANALOG_STORAGE_KEY,
  STOPWATCH_WORKSPACE_DIGITAL_STORAGE_KEY,
} from "./use-stopwatch-workspace-geometry";

// Deterministic server snapshots — the exact tests that would have
// caught the Phase 6D hydration bugs before they reached a real browser
// (see docs/ARCHITECTURE.md, Phase 6D3.1/6D4.1/6F2). Each snapshot must
// return the fixed technical-default state unconditionally, never
// reading storage, so the server render and the client's first/
// hydrating render always match by construction.
describe("Stopwatch workspace geometry server snapshots", () => {
  it("Digital server snapshot is always the default digital workspace state", () => {
    expect(stopwatchWorkspaceDigitalStore.getServerSnapshot()).toEqual(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL);
  });

  it("Analog server snapshot is always the default analog workspace state", () => {
    expect(stopwatchWorkspaceAnalogStore.getServerSnapshot()).toEqual(DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG);
  });

  it("Digital server snapshot is unaffected by a committed value", () => {
    stopwatchWorkspaceDigitalStore.commit({
      geometry: { widthPx: 500, heightPx: 300, xFraction: 0.1, yFraction: 0.9 },
      locked: true,
    });
    expect(stopwatchWorkspaceDigitalStore.getServerSnapshot()).toEqual(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL);
    expect(stopwatchWorkspaceDigitalStore.getSnapshot().locked).toBe(true);
    // Restore, so this test has no order dependency on the ones below.
    stopwatchWorkspaceDigitalStore.commit(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL);
  });
});

// Each store is created by its own createPersistedJsonPreferenceStore()
// call, giving it its own closed-over cache and listener set —
// independence here is structural, not merely observed.
describe("Stopwatch workspace geometry store independence", () => {
  it("changing Digital workspace state does not change Analog workspace state", () => {
    stopwatchWorkspaceAnalogStore.commit(DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG);
    stopwatchWorkspaceDigitalStore.commit({
      geometry: { widthPx: 600, heightPx: 400, xFraction: 0.25, yFraction: 0.75 },
      locked: true,
    });

    expect(stopwatchWorkspaceDigitalStore.getSnapshot().locked).toBe(true);
    expect(stopwatchWorkspaceAnalogStore.getSnapshot()).toEqual(DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG);

    stopwatchWorkspaceDigitalStore.commit(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL);
  });

  it("changing Analog workspace state does not change Digital workspace state", () => {
    stopwatchWorkspaceDigitalStore.commit(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL);
    stopwatchWorkspaceAnalogStore.commit({
      geometry: { widthPx: 220, heightPx: 220, xFraction: 0, yFraction: 0 },
      locked: true,
    });

    expect(stopwatchWorkspaceAnalogStore.getSnapshot().locked).toBe(true);
    expect(stopwatchWorkspaceDigitalStore.getSnapshot()).toEqual(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL);

    stopwatchWorkspaceAnalogStore.commit(DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG);
  });
});

// Two intentionally independent keys (see docs/ARCHITECTURE.md, Phase
// 6F2) — no shared cross-mode key exists, and no Countdown/Pomodoro key
// exists yet.
describe("Stopwatch workspace geometry storage keys", () => {
  it("are distinct", () => {
    expect(STOPWATCH_WORKSPACE_DIGITAL_STORAGE_KEY).not.toBe(STOPWATCH_WORKSPACE_ANALOG_STORAGE_KEY);
  });

  it("are namespaced per tool and per display mode", () => {
    expect(STOPWATCH_WORKSPACE_DIGITAL_STORAGE_KEY).toBe("igniwatch-stopwatch-workspace-digital");
    expect(STOPWATCH_WORKSPACE_ANALOG_STORAGE_KEY).toBe("igniwatch-stopwatch-workspace-analog");
  });
});

describe("Stopwatch workspace geometry default state", () => {
  it("both display modes default to unlocked", () => {
    expect(DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL.locked).toBe(false);
    expect(DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG.locked).toBe(false);
  });
});
