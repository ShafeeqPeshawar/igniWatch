import { describe, expect, it } from "vitest";
import {
  resolveNotificationContent,
  resolveNotificationEligibleKeys,
  resolveStaleNotificationKeys,
  type NotificationEligibilityInput,
} from "./notification-policy";
import type { ActiveOccurrence } from "@/lib/scheduling/ringing-coordinator";
import type { NotificationCapabilityState } from "./notification-capability";

function makeOccurrence(occurrenceKey: string, overrides: Partial<ActiveOccurrence> = {}): ActiveOccurrence {
  return {
    definitionId: occurrenceKey.split(":")[0],
    occurrenceKey,
    occurrenceInstant: Date.UTC(2026, 5, 15, 9, 0, 0),
    kind: "alarm",
    label: "",
    soundId: "bell",
    ringDuration: "30s",
    notify: true,
    ...overrides,
  };
}

function baseInput(overrides: Partial<NotificationEligibilityInput> = {}): NotificationEligibilityInput {
  return {
    activeDue: [makeOccurrence("a:1")],
    documentHidden: true,
    capability: "granted",
    attemptedKeys: new Set(),
    ...overrides,
  };
}

describe("resolveNotificationEligibleKeys", () => {
  it("A. active + notify=true + hidden + granted + not attempted -> eligible", () => {
    expect(resolveNotificationEligibleKeys(baseInput())).toEqual(["a:1"]);
  });

  it("B. active + notify=true + visible + granted -> not eligible", () => {
    expect(resolveNotificationEligibleKeys(baseInput({ documentHidden: false }))).toEqual([]);
  });

  it("C. active + notify=false + hidden + granted -> not eligible", () => {
    const input = baseInput({ activeDue: [makeOccurrence("a:1", { notify: false })] });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("D. active + hidden + denied -> not eligible", () => {
    expect(resolveNotificationEligibleKeys(baseInput({ capability: "denied" }))).toEqual([]);
  });

  it("E. active + hidden + default -> not eligible", () => {
    expect(resolveNotificationEligibleKeys(baseInput({ capability: "default" }))).toEqual([]);
  });

  it("F. active + hidden + unsupported -> not eligible", () => {
    expect(resolveNotificationEligibleKeys(baseInput({ capability: "unsupported" }))).toEqual([]);
  });

  it("G. already-attempted occurrence -> not eligible", () => {
    const input = baseInput({ attemptedKeys: new Set(["a:1"]) });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("H. two simultaneous eligible occurrences -> both returned independently", () => {
    const input = baseInput({ activeDue: [makeOccurrence("a:1"), makeOccurrence("b:1")] });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["a:1", "b:1"]);
  });

  it("I. one attempted + one unattempted -> only the unattempted one is returned", () => {
    const input = baseInput({
      activeDue: [makeOccurrence("a:1"), makeOccurrence("b:1")],
      attemptedKeys: new Set(["a:1"]),
    });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["b:1"]);
  });

  it("J. visible first -> none; the identical occurrence evaluated hidden with the same empty attempted set -> eligible (proves the approved visible->hidden behavior)", () => {
    const occurrence = makeOccurrence("a:1");
    const attemptedKeys = new Set<string>();
    const visibleResult = resolveNotificationEligibleKeys({ activeDue: [occurrence], documentHidden: false, capability: "granted", attemptedKeys });
    expect(visibleResult).toEqual([]);
    // Stateless: evaluating while visible never mutated attemptedKeys.
    expect(attemptedKeys.size).toBe(0);
    const hiddenResult = resolveNotificationEligibleKeys({ activeDue: [occurrence], documentHidden: true, capability: "granted", attemptedKeys });
    expect(hiddenResult).toEqual(["a:1"]);
  });

  it("K. the same occurrence evaluated hidden after its key is supplied in the attempted set -> not eligible", () => {
    const input = baseInput({ documentHidden: true, attemptedKeys: new Set(["a:1"]) });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("L. a future recurrence with a different occurrenceKey is independently eligible", () => {
    const input = baseInput({
      activeDue: [makeOccurrence("a:1")],
      attemptedKeys: new Set(["a:1"]), // yesterday's occurrence, already attempted
    });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);

    const tomorrow = baseInput({
      activeDue: [makeOccurrence("a:2")], // a different occurrenceInstant -> a different occurrenceKey
      attemptedKeys: new Set(["a:1"]),
    });
    expect(resolveNotificationEligibleKeys(tomorrow)).toEqual(["a:2"]);
  });

  it("M. a Sound Off ActiveOccurrence is still eligible", () => {
    const input = baseInput({ activeDue: [makeOccurrence("a:1", { soundId: "none" })] });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["a:1"]);
  });

  it("N. a different normal-sound ActiveOccurrence has identical eligibility to a Sound Off one", () => {
    const soundOff = resolveNotificationEligibleKeys(baseInput({ activeDue: [makeOccurrence("a:1", { soundId: "none" })] }));
    const audible = resolveNotificationEligibleKeys(baseInput({ activeDue: [makeOccurrence("a:1", { soundId: "chime" })] }));
    expect(soundOff).toEqual(audible);
  });

  it("never reads/depends on ringDuration or kind for eligibility", () => {
    const a = resolveNotificationEligibleKeys(baseInput({ activeDue: [makeOccurrence("a:1", { ringDuration: "until-stopped" })] }));
    const b = resolveNotificationEligibleKeys(baseInput({ activeDue: [makeOccurrence("a:1", { ringDuration: "10s" })] }));
    expect(a).toEqual(b);
  });

  it("returns an empty array (never throws) for an empty activeDue", () => {
    expect(resolveNotificationEligibleKeys(baseInput({ activeDue: [] }))).toEqual([]);
  });

  it("every non-granted capability state independently yields no eligible keys", () => {
    const states: NotificationCapabilityState[] = ["unsupported", "default", "denied"];
    for (const capability of states) {
      expect(resolveNotificationEligibleKeys(baseInput({ capability }))).toEqual([]);
    }
  });
});

describe("resolveNotificationEligibleKeys — Reminder kind & mixed Alarm+Reminder (Phase 7E.5)", () => {
  function makeReminder(occurrenceKey: string, overrides: Partial<ActiveOccurrence> = {}): ActiveOccurrence {
    return makeOccurrence(occurrenceKey, { kind: "reminder", label: "Call John", ...overrides });
  }

  it("A. a Reminder, active + notify=true + hidden + granted + not attempted -> eligible", () => {
    const input = baseInput({ activeDue: [makeReminder("r:1")] });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["r:1"]);
  });

  it("B. a Reminder with notify=false -> not eligible", () => {
    const input = baseInput({ activeDue: [makeReminder("r:1", { notify: false })] });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("C/D/E. a Reminder evaluated while visible is not eligible and does not consume its attempt; the identical Reminder evaluated once hidden is then eligible", () => {
    const occurrence = makeReminder("r:1");
    const attemptedKeys = new Set<string>();
    const visibleResult = resolveNotificationEligibleKeys({ activeDue: [occurrence], documentHidden: false, capability: "granted", attemptedKeys });
    expect(visibleResult).toEqual([]);
    expect(attemptedKeys.size).toBe(0);
    const hiddenResult = resolveNotificationEligibleKeys({ activeDue: [occurrence], documentHidden: true, capability: "granted", attemptedKeys });
    expect(hiddenResult).toEqual(["r:1"]);
  });

  it("J. a Sound Off Reminder is still eligible — eligibility never reads soundId, for either kind", () => {
    const input = baseInput({ activeDue: [makeReminder("r:1", { soundId: "none" })] });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["r:1"]);
  });

  it("K. two active Reminders — one already attempted does not block the other", () => {
    const input = baseInput({
      activeDue: [makeReminder("r:1"), makeReminder("r:2")],
      attemptedKeys: new Set(["r:1"]),
    });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["r:2"]);
  });

  it("L. an already-attempted Alarm does not block a simultaneously-active, unattempted Reminder", () => {
    const input = baseInput({
      activeDue: [makeOccurrence("a:1"), makeReminder("r:1")],
      attemptedKeys: new Set(["a:1"]),
    });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["r:1"]);
  });

  it("M. an already-attempted Reminder does not block a simultaneously-active, unattempted Alarm", () => {
    const input = baseInput({
      activeDue: [makeReminder("r:1"), makeOccurrence("a:1")],
      attemptedKeys: new Set(["r:1"]),
    });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["a:1"]);
  });

  it("N. the same Reminder occurrenceKey is never returned twice once attempted, across repeated evaluations in one session", () => {
    const occurrence = makeReminder("r:1");
    const attemptedKeys = new Set<string>();
    const first = resolveNotificationEligibleKeys({ activeDue: [occurrence], documentHidden: true, capability: "granted", attemptedKeys });
    expect(first).toEqual(["r:1"]);
    attemptedKeys.add("r:1"); // simulates the bridge marking it attempted immediately after this first pass
    const second = resolveNotificationEligibleKeys({ activeDue: [occurrence], documentHidden: true, capability: "granted", attemptedKeys });
    expect(second).toEqual([]);
  });

  it("O. a later Reminder occurrence with a different occurrenceKey (a new instant) remains independently eligible after the prior one was attempted", () => {
    const attemptedKeys = new Set(["r:1"]); // an earlier occurrence of the same Reminder definition, already attempted
    const input = baseInput({ activeDue: [makeReminder("r:2")], attemptedKeys });
    expect(resolveNotificationEligibleKeys(input)).toEqual(["r:2"]);
  });

  it("T. an Overdue Reminder (no longer a member of activeDue) is never eligible, regardless of notify/capability — eligibility only ever considers activeDue's own members", () => {
    const input = baseInput({ activeDue: [] }); // the Overdue occurrence has already left activeDue entirely
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("U. a denied capability produces no Reminder eligibility", () => {
    const input = baseInput({ activeDue: [makeReminder("r:1")], capability: "denied" });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("V. an unsupported capability produces no Reminder eligibility", () => {
    const input = baseInput({ activeDue: [makeReminder("r:1")], capability: "unsupported" });
    expect(resolveNotificationEligibleKeys(input)).toEqual([]);
  });

  it("kind itself never affects eligibility — an identical Alarm and Reminder (same notify/hidden/capability/attempted state) resolve identically", () => {
    const alarmResult = resolveNotificationEligibleKeys(baseInput({ activeDue: [makeOccurrence("x:1")] }));
    const reminderResult = resolveNotificationEligibleKeys(baseInput({ activeDue: [makeReminder("x:1")] }));
    expect(alarmResult).toEqual(reminderResult);
  });
});

describe("resolveStaleNotificationKeys", () => {
  it("O. an open key absent from active occurrences is stale", () => {
    expect(resolveStaleNotificationKeys([], new Set(["a:1"]))).toEqual(["a:1"]);
  });

  it("P. an open key still present among active occurrences is not stale", () => {
    expect(resolveStaleNotificationKeys([makeOccurrence("a:1")], new Set(["a:1"]))).toEqual([]);
  });

  it("Q. multiple stale keys are all identified correctly, alongside a still-active one that is not", () => {
    const activeDue = [makeOccurrence("b:1")];
    const openKeys = new Set(["a:1", "b:1", "c:1"]);
    expect(resolveStaleNotificationKeys(activeDue, openKeys)).toEqual(["a:1", "c:1"]);
  });

  it("returns an empty array when every open key is still active", () => {
    const activeDue = [makeOccurrence("a:1"), makeOccurrence("b:1")];
    expect(resolveStaleNotificationKeys(activeDue, new Set(["a:1", "b:1"]))).toEqual([]);
  });

  it("returns an empty array for an empty openKeys set", () => {
    expect(resolveStaleNotificationKeys([makeOccurrence("a:1")], new Set())).toEqual([]);
  });

  it("Phase 7E.5 — R/S. a mixed Alarm+Reminder Done all/Dismiss all/Clear all leaves activeDue empty, so every open key of either kind is correctly identified as stale for cleanup", () => {
    const openKeys = new Set(["a:1", "r:1", "r:2"]); // one Alarm, two Reminders, all just acknowledged
    expect(resolveStaleNotificationKeys([], openKeys)).toEqual(["a:1", "r:1", "r:2"]);
  });

  it("Phase 7E.5 — acknowledging one occurrence (of either kind) in a mixed active set only stales its own key, never a sibling of the other kind", () => {
    // "a:1" (the Alarm) was just Dismissed and left activeDue; "r:1" (the Reminder) remains active.
    const activeDue = [makeOccurrence("r:1", { kind: "reminder", label: "Still active" })];
    const openKeys = new Set(["a:1", "r:1"]);
    expect(resolveStaleNotificationKeys(activeDue, openKeys)).toEqual(["a:1"]);
  });
});

describe("resolveNotificationContent", () => {
  it("1. uses the occurrence's label as the body when present", () => {
    const content = resolveNotificationContent({ occurrenceKey: "a:1", label: "Morning workout", kind: "alarm" }, "09:00");
    expect(content.body).toBe("Morning workout");
  });

  it("2. falls back to the already-formatted occurrence time when there is no label", () => {
    const content = resolveNotificationContent({ occurrenceKey: "a:1", label: "", kind: "alarm" }, "09:00");
    expect(content.body).toBe("09:00");
  });

  it("3. the tag derives from occurrenceKey, prefixed", () => {
    const content = resolveNotificationContent({ occurrenceKey: "a:1700000000000", label: "", kind: "alarm" }, "09:00");
    expect(content.tag).toBe("igniwatch-alarm-a:1700000000000");
  });

  it("5. two different occurrenceKeys produce two distinct tags", () => {
    const first = resolveNotificationContent({ occurrenceKey: "a:1", label: "", kind: "alarm" }, "09:00");
    const second = resolveNotificationContent({ occurrenceKey: "a:2", label: "", kind: "alarm" }, "09:00");
    expect(first.tag).not.toBe(second.tag);
  });

  it("an Alarm's title is unchanged — the fixed 'Alarm · igniWatch' string, regardless of label/time", () => {
    const labeled = resolveNotificationContent({ occurrenceKey: "a:1", label: "Wake up", kind: "alarm" }, "09:00");
    const unlabeled = resolveNotificationContent({ occurrenceKey: "b:1", label: "", kind: "alarm" }, "17:30");
    expect(labeled.title).toBe("Alarm · igniWatch");
    expect(unlabeled.title).toBe("Alarm · igniWatch");
  });

  // Phase 7E.2 — kind-aware content, per the Phase 7E.1 freeze.
  it("a Reminder's title reads 'Reminder · igniWatch', never 'Alarm'", () => {
    const content = resolveNotificationContent({ occurrenceKey: "r:1", label: "Call John", kind: "reminder" }, "16:00");
    expect(content.title).toBe("Reminder · igniWatch");
    expect(content.title).not.toContain("Alarm");
  });

  it("a Reminder's body uses its required message, exactly like a labeled Alarm's body logic", () => {
    const content = resolveNotificationContent({ occurrenceKey: "r:1", label: "Check the oven", kind: "reminder" }, "16:00");
    expect(content.body).toBe("Check the oven");
  });

  it("Reminder content never says 'Alarm' anywhere (title or body)", () => {
    const content = resolveNotificationContent({ occurrenceKey: "r:1", label: "Call John", kind: "reminder" }, "16:00");
    expect(content.title).not.toContain("Alarm");
    expect(content.body).not.toContain("Alarm");
  });

  it("Reminder tag uses the same prefix convention as Alarm — an internal dedup key, not kind-differentiated content", () => {
    const content = resolveNotificationContent({ occurrenceKey: "r:1700000000000", label: "Call John", kind: "reminder" }, "16:00");
    expect(content.tag).toBe("igniwatch-alarm-r:1700000000000");
  });
});
