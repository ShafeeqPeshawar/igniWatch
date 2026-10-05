import { describe, expect, it } from "vitest";
import { hasActiveAlarmOccurrence } from "./use-alarm-ambient-interruption-bridge";
import type { ActiveOccurrence } from "@/lib/scheduling/ringing-coordinator";

// `useAlarmAmbientInterruptionBridge` itself (the React hook) is
// deliberately not rendered/tested here — this codebase has no
// component-testing dependency, mirroring `use-alarm-audio-bridge.ts`'s
// own identical precedent. Only the pure kind-filtering decision,
// `hasActiveAlarmOccurrence`, is exercised directly.

function buildOccurrence(overrides: Partial<ActiveOccurrence> = {}): ActiveOccurrence {
  return {
    definitionId: "def-1",
    occurrenceKey: "def-1:1000",
    occurrenceInstant: 1000,
    kind: "alarm",
    label: "",
    soundId: "alarm",
    ringDuration: "30s",
    notify: false,
    ...overrides,
  };
}

describe("hasActiveAlarmOccurrence", () => {
  it("is false for an empty activeDue", () => {
    expect(hasActiveAlarmOccurrence([])).toBe(false);
  });

  it("is true when a single Alarm-kind occurrence is active", () => {
    expect(hasActiveAlarmOccurrence([buildOccurrence({ kind: "alarm" })])).toBe(true);
  });

  it("is false when only Reminder-kind occurrences are active", () => {
    expect(hasActiveAlarmOccurrence([buildOccurrence({ kind: "reminder", occurrenceKey: "def-2:1000" })])).toBe(false);
  });

  it("is true when both an Alarm and a Reminder are active simultaneously", () => {
    const occurrences = [
      buildOccurrence({ kind: "alarm", occurrenceKey: "def-1:1000" }),
      buildOccurrence({ kind: "reminder", occurrenceKey: "def-2:1000" }),
    ];
    expect(hasActiveAlarmOccurrence(occurrences)).toBe(true);
  });

  it("is true for multiple simultaneous Alarm-kind occurrences", () => {
    const occurrences = [
      buildOccurrence({ kind: "alarm", occurrenceKey: "def-1:1000" }),
      buildOccurrence({ kind: "alarm", occurrenceKey: "def-2:2000" }),
    ];
    expect(hasActiveAlarmOccurrence(occurrences)).toBe(true);
  });

  it("stays true when one of two active Alarms is removed and the other remains", () => {
    const bothActive = [
      buildOccurrence({ kind: "alarm", occurrenceKey: "def-1:1000" }),
      buildOccurrence({ kind: "alarm", occurrenceKey: "def-2:2000" }),
    ];
    expect(hasActiveAlarmOccurrence(bothActive)).toBe(true);

    const onlySecondRemains = bothActive.filter((occurrence) => occurrence.occurrenceKey !== "def-1:1000");
    expect(hasActiveAlarmOccurrence(onlySecondRemains)).toBe(true);
  });

  it("becomes false only once the last Alarm-kind occurrence is removed", () => {
    const onlySecondRemains = [buildOccurrence({ kind: "alarm", occurrenceKey: "def-2:2000" })];
    expect(hasActiveAlarmOccurrence(onlySecondRemains)).toBe(true);
    expect(hasActiveAlarmOccurrence([])).toBe(false);
  });

  it("a Sound-Off Alarm (soundId: none) still counts — the trigger is kind, not audio configuration", () => {
    expect(hasActiveAlarmOccurrence([buildOccurrence({ kind: "alarm", soundId: "none" })])).toBe(true);
  });
});
