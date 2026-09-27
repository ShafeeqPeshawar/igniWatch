import { describe, expect, it } from "vitest";
import {
  acknowledgeOccurrenceInList,
  acknowledgeOccurrencesInList,
  addAlarmToList,
  findEarliestUpcomingAlarm,
  removeAlarmFromList,
  setAlarmEnabledInList,
  sortByNextOccurrenceAscending,
  updateAlarmInList,
} from "./alarm-list";
import type { ScheduledItemDefinition } from "./scheduled-item";

const TIME_ZONE = "Europe/London";
const CREATED_AT = Date.UTC(2026, 5, 15, 12, 0, 0);

function makeDefinition(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
  return {
    id: "existing-1",
    kind: "alarm",
    label: "",
    recurrence: { type: "daily", hour: 7, minute: 30 },
    enabled: true,
    notify: false,
    createdAt: CREATED_AT,
    scheduleEffectiveFrom: null,
    lastHandledOccurrenceKey: null,
    ...overrides,
  };
}

describe("addAlarmToList", () => {
  it("appends a valid alarm to the list", () => {
    const result = addAlarmToList([], { id: "new-1", kind: "alarm", label: "", recurrence: { type: "daily", hour: 7, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.list).toHaveLength(1);
    expect(result.list[0].id).toBe("new-1");
  });

  it("preserves the existing list order, adding the new item last", () => {
    const existing = [makeDefinition({ id: "a" }), makeDefinition({ id: "b" })];
    const result = addAlarmToList(existing, { id: "c", kind: "alarm", label: "", recurrence: { type: "daily", hour: 7, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.list.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });

  it("propagates a domain validation failure without mutating the list", () => {
    const result = addAlarmToList([], { id: "new-1", kind: "reminder", label: "  ", recurrence: { type: "daily", hour: 7, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result).toEqual({ ok: false, reason: "empty-label" });
  });
});

describe("updateAlarmInList", () => {
  it("replaces the matching item in place, preserving list position", () => {
    const list = [makeDefinition({ id: "a" }), makeDefinition({ id: "b" }), makeDefinition({ id: "c" })];
    const result = updateAlarmInList(list, "b", { label: "New label", recurrence: { type: "daily", hour: 9, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.list.map((item) => item.id)).toEqual(["a", "b", "c"]);
    expect(result.list[1].label).toBe("New label");
    expect(result.list[1].recurrence).toEqual({ type: "daily", hour: 9, minute: 0 });
  });

  it("leaves every other item untouched", () => {
    const list = [makeDefinition({ id: "a", label: "Keep me" }), makeDefinition({ id: "b" })];
    const result = updateAlarmInList(list, "b", { label: "x", recurrence: { type: "daily", hour: 9, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.list[0]).toBe(list[0]);
  });

  it("returns not-found for a missing id", () => {
    const result = updateAlarmInList([makeDefinition({ id: "a" })], "missing", { label: "x", recurrence: { type: "daily", hour: 9, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result).toEqual({ ok: false, reason: "not-found" });
  });

  it("propagates a domain validation failure without mutating the list", () => {
    const list = [makeDefinition({ id: "a" })];
    const result = updateAlarmInList(list, "a", { label: "x", recurrence: { type: "daily", hour: 99, minute: 0 } }, CREATED_AT, TIME_ZONE);
    expect(result).toEqual({ ok: false, reason: "invalid-recurrence" });
  });
});

describe("removeAlarmFromList", () => {
  it("removes the matching item", () => {
    const list = [makeDefinition({ id: "a" }), makeDefinition({ id: "b" })];
    expect(removeAlarmFromList(list, "a").map((item) => item.id)).toEqual(["b"]);
  });

  it("is a no-op for an id that doesn't exist", () => {
    const list = [makeDefinition({ id: "a" })];
    expect(removeAlarmFromList(list, "missing")).toEqual(list);
  });
});

describe("setAlarmEnabledInList", () => {
  it("changes only the matching item's enabled state", () => {
    const list = [makeDefinition({ id: "a", enabled: true }), makeDefinition({ id: "b", enabled: true })];
    const result = setAlarmEnabledInList(list, "a", false);
    expect(result[0].enabled).toBe(false);
    expect(result[1].enabled).toBe(true);
  });

  it("preserves createdAt and lastHandledOccurrenceKey when disabling", () => {
    const list = [makeDefinition({ id: "a", lastHandledOccurrenceKey: "a:123" })];
    const result = setAlarmEnabledInList(list, "a", false);
    expect(result[0].createdAt).toBe(CREATED_AT);
    expect(result[0].lastHandledOccurrenceKey).toBe("a:123");
  });

  it("is a no-op for an id that doesn't exist", () => {
    const list = [makeDefinition({ id: "a" })];
    expect(setAlarmEnabledInList(list, "missing", false)).toEqual(list);
  });
});

describe("findEarliestUpcomingAlarm", () => {
  // CREATED_AT is 13:00 BST — every `now`/occurrence-hour combination below
  // is deliberately chosen to stay after it, so the Phase 7B.1/7C1
  // creation-boundary floor never interferes with what these tests are
  // actually about (selecting the earliest among several candidates).
  const now = Date.UTC(2026, 5, 15, 13, 30, 0); // 14:30 BST — after CREATED_AT

  it("returns null for an empty list", () => {
    expect(findEarliestUpcomingAlarm([], now, TIME_ZONE)).toBeNull();
  });

  it("returns null when every definition is disabled", () => {
    const list = [makeDefinition({ id: "a", enabled: false, recurrence: { type: "daily", hour: 20, minute: 0 } })];
    expect(findEarliestUpcomingAlarm(list, now, TIME_ZONE)).toBeNull();
  });

  it("skips disabled definitions and returns the earliest among enabled ones", () => {
    const list = [
      makeDefinition({ id: "disabled-earlier", enabled: false, recurrence: { type: "daily", hour: 15, minute: 0 } }),
      makeDefinition({ id: "enabled-later", enabled: true, recurrence: { type: "daily", hour: 22, minute: 0 } }),
      makeDefinition({ id: "enabled-earlier", enabled: true, recurrence: { type: "daily", hour: 18, minute: 0 } }),
    ];
    const result = findEarliestUpcomingAlarm(list, now, TIME_ZONE);
    expect(result?.definition.id).toBe("enabled-earlier");
  });

  it("an occurrence exactly at now still counts as the next one", () => {
    const exactNow = Date.UTC(2026, 5, 15, 14, 0, 0); // 15:00 BST — after CREATED_AT
    const list = [makeDefinition({ id: "a", enabled: true, recurrence: { type: "daily", hour: 15, minute: 0 } })];
    const result = findEarliestUpcomingAlarm(list, exactNow, TIME_ZONE);
    expect(result?.instant).toBe(exactNow);
  });

  it("carries a non-empty label through creation and into the hero selection (Phase 7C1 populated-review regression)", () => {
    const added = addAlarmToList(
      [],
      { id: "a1", kind: "alarm", label: "Evening Test", recurrence: { type: "daily", hour: 18, minute: 30 } },
      CREATED_AT,
      TIME_ZONE,
    );
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.list[0].label).toBe("Evening Test");
    const result = findEarliestUpcomingAlarm(added.list, now, TIME_ZONE);
    expect(result?.definition.label).toBe("Evening Test");
  });
});

describe("acknowledgeOccurrenceInList", () => {
  it("sets lastHandledOccurrenceKey on the matching item and changes nothing else", () => {
    const list = [makeDefinition({ id: "a", label: "Evening Test", enabled: false })];
    const result = acknowledgeOccurrenceInList(list, "a", "a:123456");
    expect(result[0].lastHandledOccurrenceKey).toBe("a:123456");
    expect(result[0].label).toBe("Evening Test");
    expect(result[0].enabled).toBe(false);
    expect(result[0].createdAt).toBe(CREATED_AT);
    expect(result[0].scheduleEffectiveFrom).toBeNull();
  });

  it("leaves every other item untouched", () => {
    const list = [makeDefinition({ id: "a" }), makeDefinition({ id: "b", lastHandledOccurrenceKey: null })];
    const result = acknowledgeOccurrenceInList(list, "a", "a:123456");
    expect(result[1]).toBe(list[1]);
  });

  it("is a safe no-op for an id that no longer exists (definition deleted while its occurrence was active)", () => {
    const list = [makeDefinition({ id: "a" })];
    const result = acknowledgeOccurrenceInList(list, "missing", "missing:123456");
    expect(result).toEqual(list);
  });
});

describe("acknowledgeOccurrencesInList (Phase 7C2.4 Dismiss All bug regression)", () => {
  // Human browser testing found Dismiss All with two simultaneously-active
  // alarms left one of them active after all — traced to `dismissAll`
  // calling the single-target `acknowledgeOccurrence` hook method twice in
  // a row, each call closing over the SAME pre-loop `alarms` snapshot, so
  // the second `commitAlarms` call silently overwrote the first
  // acknowledgement. This describe block is the regression coverage for
  // the fix: batching every target into one pure, correctly-threaded pass.

  it("acknowledges every target, not only the last one processed", () => {
    const list = [makeDefinition({ id: "a", lastHandledOccurrenceKey: null }), makeDefinition({ id: "b", lastHandledOccurrenceKey: null })];
    const result = acknowledgeOccurrencesInList(list, [
      { id: "a", occurrenceKey: "a:100" },
      { id: "b", occurrenceKey: "b:200" },
    ]);
    expect(result.find((item) => item.id === "a")!.lastHandledOccurrenceKey).toBe("a:100");
    expect(result.find((item) => item.id === "b")!.lastHandledOccurrenceKey).toBe("b:200");
  });

  it("produces the same result regardless of target order", () => {
    const list = [makeDefinition({ id: "a" }), makeDefinition({ id: "b" })];
    const forward = acknowledgeOccurrencesInList(list, [
      { id: "a", occurrenceKey: "a:100" },
      { id: "b", occurrenceKey: "b:200" },
    ]);
    const backward = acknowledgeOccurrencesInList(list, [
      { id: "b", occurrenceKey: "b:200" },
      { id: "a", occurrenceKey: "a:100" },
    ]);
    expect(forward.find((item) => item.id === "a")!.lastHandledOccurrenceKey).toBe("a:100");
    expect(forward.find((item) => item.id === "b")!.lastHandledOccurrenceKey).toBe("b:200");
    expect(backward.find((item) => item.id === "a")!.lastHandledOccurrenceKey).toBe("a:100");
    expect(backward.find((item) => item.id === "b")!.lastHandledOccurrenceKey).toBe("b:200");
  });

  it("leaves every other item untouched", () => {
    const list = [makeDefinition({ id: "a" }), makeDefinition({ id: "b" }), makeDefinition({ id: "c", label: "Keep me" })];
    const result = acknowledgeOccurrencesInList(list, [
      { id: "a", occurrenceKey: "a:100" },
      { id: "b", occurrenceKey: "b:200" },
    ]);
    expect(result[2]).toBe(list[2]);
  });

  it("is a no-op for an empty target list", () => {
    const list = [makeDefinition({ id: "a" })];
    expect(acknowledgeOccurrencesInList(list, [])).toEqual(list);
  });

  it("safely skips a target whose id no longer exists while still acknowledging the rest", () => {
    const list = [makeDefinition({ id: "a" })];
    const result = acknowledgeOccurrencesInList(list, [
      { id: "missing", occurrenceKey: "missing:1" },
      { id: "a", occurrenceKey: "a:100" },
    ]);
    expect(result.find((item) => item.id === "a")!.lastHandledOccurrenceKey).toBe("a:100");
  });
});

describe("sortByNextOccurrenceAscending (Phase 7E.3)", () => {
  const now = Date.UTC(2026, 5, 15, 13, 30, 0); // 14:30 BST — after CREATED_AT

  it("orders enabled items by next-occurrence instant ascending", () => {
    const list = [
      makeDefinition({ id: "later", kind: "reminder", label: "z", recurrence: { type: "daily", hour: 22, minute: 0 } }),
      makeDefinition({ id: "earlier", kind: "reminder", label: "a", recurrence: { type: "daily", hour: 15, minute: 0 } }),
      makeDefinition({ id: "middle", kind: "reminder", label: "m", recurrence: { type: "daily", hour: 18, minute: 0 } }),
    ];
    const sorted = sortByNextOccurrenceAscending(list, now, TIME_ZONE);
    expect(sorted.map((item) => item.id)).toEqual(["earlier", "middle", "later"]);
  });

  it("returns a new array — never mutates the input", () => {
    const list = [makeDefinition({ id: "a" }), makeDefinition({ id: "b" })];
    const sorted = sortByNextOccurrenceAscending(list, now, TIME_ZONE);
    expect(sorted).not.toBe(list);
    expect(list.map((item) => item.id)).toEqual(["a", "b"]); // original order untouched
  });

  it("sorts disabled/no-next-occurrence items to the end, in their original relative order", () => {
    const list = [
      makeDefinition({ id: "disabled-1", enabled: false }),
      makeDefinition({ id: "scheduled", enabled: true, recurrence: { type: "daily", hour: 15, minute: 0 } }),
      makeDefinition({ id: "disabled-2", enabled: false }),
    ];
    const sorted = sortByNextOccurrenceAscending(list, now, TIME_ZONE);
    expect(sorted.map((item) => item.id)).toEqual(["scheduled", "disabled-1", "disabled-2"]);
  });

  it("is stable for two items sharing the exact same next-occurrence instant", () => {
    const list = [
      makeDefinition({ id: "first", recurrence: { type: "daily", hour: 15, minute: 0 } }),
      makeDefinition({ id: "second", recurrence: { type: "daily", hour: 15, minute: 0 } }),
    ];
    const sorted = sortByNextOccurrenceAscending(list, now, TIME_ZONE);
    expect(sorted.map((item) => item.id)).toEqual(["first", "second"]);
  });

  it("returns an empty array for an empty list", () => {
    expect(sortByNextOccurrenceAscending([], now, TIME_ZONE)).toEqual([]);
  });
});
