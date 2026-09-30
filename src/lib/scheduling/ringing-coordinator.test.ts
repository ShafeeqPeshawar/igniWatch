import { describe, expect, it } from "vitest";
import {
  audioTurnFinished,
  createInitialRingingCoordinatorState,
  dismissAll,
  dismissOccurrence,
  planDismissAll,
  planDismissOccurrence,
  reconcileAlarmRuntime,
  reconcileDue,
  type DueOccurrenceResolution,
  type RingingCoordinatorState,
} from "./ringing-coordinator";
import type { CompletionSoundId } from "@/lib/audio/completion-sounds";
import type { RingDurationId } from "@/lib/audio/alarm-schedule";
import type { ScheduledItemDefinition, ScheduledItemKind } from "./scheduled-item";

const CREATED_AT = Date.UTC(2026, 5, 15, 6, 0, 0);

function makeDefinition(id: string, overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
  return {
    id,
    kind: "alarm",
    label: "",
    recurrence: { type: "daily", hour: 9, minute: 0 },
    enabled: true,
    notify: false,
    createdAt: CREATED_AT,
    scheduleEffectiveFrom: null,
    lastHandledOccurrenceKey: null,
    ...overrides,
  };
}

function makeDue(
  id: string,
  occurrenceInstant: number,
  options: { soundId?: CompletionSoundId; ringDuration?: RingDurationId; label?: string; notify?: boolean; kind?: ScheduledItemKind } = {},
): DueOccurrenceResolution {
  return {
    status: "due",
    definition: makeDefinition(id, {
      soundId: options.soundId,
      ringDuration: options.ringDuration,
      label: options.label ?? "",
      notify: options.notify ?? false,
      kind: options.kind ?? "alarm",
    }),
    occurrenceInstant,
    occurrenceKey: `${id}:${occurrenceInstant}`,
  };
}

const T0 = Date.UTC(2026, 5, 15, 9, 0, 0); // 09:00
const T1 = Date.UTC(2026, 5, 15, 9, 1, 0); // 09:01

describe("createInitialRingingCoordinatorState", () => {
  it("starts empty, no owner, no attempted keys", () => {
    const state = createInitialRingingCoordinatorState();
    expect(state.activeDue).toEqual([]);
    expect(state.currentAudioOwnerKey).toBeNull();
    expect(state.audioAttemptedKeys.size).toBe(0);
  });
});

describe("reconcileDue", () => {
  it("a single due occurrence becomes active and the audio owner", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    expect(state.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + T0]);
    expect(state.currentAudioOwnerKey).toBe("a:" + T0);
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
  });

  it("repeated reconciliation of the same occurrence does not duplicate it", () => {
    const due = makeDue("a", T0, { soundId: "bell" });
    let state = reconcileDue(createInitialRingingCoordinatorState(), [due]);
    state = reconcileDue(state, [due]);
    state = reconcileDue(state, [due]);
    expect(state.activeDue).toHaveLength(1);
    expect(state.currentAudioOwnerKey).toBe(due.occurrenceKey);
  });

  it("orders active occurrences by occurrenceInstant ascending", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("b", T1, { soundId: "bell" }),
      makeDue("a", T0, { soundId: "bell" }),
    ]);
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
  });

  it("breaks an exact-instant tie deterministically by occurrenceKey", () => {
    const stateAB = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("b", T0, { soundId: "bell" }),
      makeDue("a", T0, { soundId: "digital" }),
    ]);
    const stateBA = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "digital" }),
      makeDue("b", T0, { soundId: "bell" }),
    ]);
    expect(stateAB.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
    expect(stateBA.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
  });

  it("multiple simultaneous occurrences all become active", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T0, { soundId: "digital" }),
      makeDue("c", T0, { soundId: "chime" }),
    ]);
    expect(state.activeDue).toHaveLength(3);
  });

  it("only the earliest eligible occurrence owns audio", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("b", T1, { soundId: "digital" }),
      makeDue("a", T0, { soundId: "bell" }),
    ]);
    expect(state.currentAudioOwnerKey).toBe("a:" + T0);
  });

  it("marks the promoted occurrence's audio-attempted state immediately", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
  });

  it("does not remove an active occurrence merely because a later reconcile call omits it", () => {
    let state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    state = reconcileDue(state, []); // a clock-rollback-like blip: nothing currently reported due
    expect(state.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + T0]);
  });

  it("does not mutate the caller-provided state object", () => {
    const initial = createInitialRingingCoordinatorState();
    const snapshotKeys = [...initial.audioAttemptedKeys];
    reconcileDue(initial, [makeDue("a", T0, { soundId: "bell" })]);
    expect(initial.activeDue).toEqual([]);
    expect([...initial.audioAttemptedKeys]).toEqual(snapshotKeys);
  });
});

describe("ActiveOccurrence.notify snapshot (Phase 7D.3a)", () => {
  it("R. snapshots notify=true from the definition when the occurrence activates", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell", notify: true })]);
    expect(state.activeDue[0].notify).toBe(true);
  });

  it("S. snapshots notify=false from the definition when the occurrence activates", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell", notify: false })]);
    expect(state.activeDue[0].notify).toBe(false);
  });

  it("T. changing the definition's notify preference after activation does not mutate the already-created ActiveOccurrence snapshot", () => {
    const dueAtActivation = makeDue("a", T0, { soundId: "bell", notify: true });
    let state = reconcileDue(createInitialRingingCoordinatorState(), [dueAtActivation]);
    expect(state.activeDue[0].notify).toBe(true);

    // A later reconciliation pass reporting the *same* occurrenceKey but with
    // notify now flipped to false (as if the definition had been edited)
    // must not change the already-active snapshot — reconcileDue unions by
    // occurrenceKey and leaves an already-present entry untouched, exactly
    // like it already does for soundId/ringDuration/label.
    const sameOccurrenceEdited = makeDue("a", T0, { soundId: "bell", notify: false });
    state = reconcileDue(state, [sameOccurrenceEdited]);
    expect(state.activeDue[0].notify).toBe(true);
  });

  it("a Sound Off occurrence still snapshots its own notify value independent of soundId", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "none", notify: true })]);
    expect(state.activeDue[0].notify).toBe(true);
    expect(state.activeDue[0].soundId).toBe("none");
  });
});

describe("ActiveOccurrence.kind — mixed Alarm+Reminder pure data distinction (Phase 7E.2)", () => {
  it("simultaneously-active Alarm and Reminder occurrences each retain their own correct kind, with no live definition lookup needed", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("alarm-a", T0, { kind: "alarm", label: "" }),
      makeDue("reminder-r", T0, { kind: "reminder", label: "Call John" }),
    ]);
    expect(state.activeDue).toHaveLength(2);
    const alarmOccurrence = state.activeDue.find((occurrence) => occurrence.definitionId === "alarm-a");
    const reminderOccurrence = state.activeDue.find((occurrence) => occurrence.definitionId === "reminder-r");
    expect(alarmOccurrence?.kind).toBe("alarm");
    expect(reminderOccurrence?.kind).toBe("reminder");
  });

  it("kind snapshot is unaffected by coordinator ordering/ownership — an Alarm and a Reminder due at the same instant order deterministically by occurrenceKey, unaffected by kind", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("z-reminder", T0, { kind: "reminder", label: "Check the oven", soundId: "none" }),
      makeDue("a-alarm", T0, { kind: "alarm", soundId: "bell" }),
    ]);
    // Existing, unmodified ordering rule: occurrenceInstant ascending, ties broken by occurrenceKey — kind plays no role.
    expect(state.activeDue.map((occurrence) => occurrence.definitionId)).toEqual(["a-alarm", "z-reminder"]);
  });
});

describe("Sound Off", () => {
  it("a Sound Off occurrence becomes active but never becomes audio owner", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "none" })]);
    expect(state.activeDue).toHaveLength(1);
    expect(state.currentAudioOwnerKey).toBeNull();
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
  });

  it("a Sound Off first candidate is consumed and an audible second candidate is promoted in the same transition", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "none" }),
      makeDue("b", T1, { soundId: "bell" }),
    ]);
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
    expect(state.audioAttemptedKeys.has("b:" + T1)).toBe(true);
    expect(state.currentAudioOwnerKey).toBe("b:" + T1);
  });

  it("multiple Sound Off occurrences are all consumed without ever leaving an owner", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "none" }),
      makeDue("b", T1, { soundId: "none" }),
    ]);
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
    expect(state.audioAttemptedKeys.has("b:" + T1)).toBe(true);
    expect(state.currentAudioOwnerKey).toBeNull();
    expect(state.activeDue).toHaveLength(2);
  });
});

describe("finite ring-duration sequence (A + B)", () => {
  function activate(): RingingCoordinatorState {
    return reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell", ringDuration: "10s" }),
      makeDue("b", T0, { soundId: "digital", ringDuration: "10s" }),
    ]);
  }

  it("A owns audio after activation, both active, only A attempted", () => {
    const state = activate();
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
    expect(state.currentAudioOwnerKey).toBe("a:" + T0);
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
    expect(state.audioAttemptedKeys.has("b:" + T0)).toBe(false);
  });

  it("A's natural completion leaves A active and promotes B", () => {
    const activated = activate();
    const state = audioTurnFinished(activated, "a:" + T0);
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
    expect(state.currentAudioOwnerKey).toBe("b:" + T0);
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
    expect(state.audioAttemptedKeys.has("b:" + T0)).toBe(true);
  });

  it("B's natural completion leaves both active and silent, owner null", () => {
    const activated = activate();
    const afterA = audioTurnFinished(activated, "a:" + T0);
    const state = audioTurnFinished(afterA, "b:" + T0);
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
    expect(state.currentAudioOwnerKey).toBeNull();
    expect(state.audioAttemptedKeys.has("a:" + T0)).toBe(true);
    expect(state.audioAttemptedKeys.has("b:" + T0)).toBe(true);
  });

  it("repeated reconciliation after A and B are both silent does not restart either", () => {
    const activated = activate();
    const afterA = audioTurnFinished(activated, "a:" + T0);
    const afterB = audioTurnFinished(afterA, "b:" + T0);
    const reconciled = reconcileDue(afterB, [
      makeDue("a", T0, { soundId: "bell", ringDuration: "10s" }),
      makeDue("b", T0, { soundId: "digital", ringDuration: "10s" }),
    ]);
    expect(reconciled.currentAudioOwnerKey).toBeNull();
    expect(reconciled.activeDue).toHaveLength(2);
  });

  it("a newly-due C can become owner after A and B are silent", () => {
    const activated = activate();
    const afterA = audioTurnFinished(activated, "a:" + T0);
    const afterB = audioTurnFinished(afterA, "b:" + T0);
    const state = reconcileDue(afterB, [makeDue("c", T1, { soundId: "chime" })]);
    expect(state.currentAudioOwnerKey).toBe("c:" + T1);
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a", "b", "c"]);
  });
});

describe("Until Stopped", () => {
  it("an Until Stopped owner is not preempted when another occurrence joins", () => {
    const activated = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell", ringDuration: "until-stopped" }),
    ]);
    expect(activated.currentAudioOwnerKey).toBe("a:" + T0);

    const state = reconcileDue(activated, [makeDue("b", T1, { soundId: "digital" })]);
    expect(state.currentAudioOwnerKey).toBe("a:" + T0); // unchanged — not preempted
    expect(state.audioAttemptedKeys.has("b:" + T1)).toBe(false); // B not yet attempted — its turn is still pending
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]);
  });

  it("the queued occurrence gets its turn only after the Until Stopped owner is dismissed", () => {
    const activated = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell", ringDuration: "until-stopped" }),
    ]);
    const joined = reconcileDue(activated, [makeDue("b", T1, { soundId: "digital" })]);
    const state = dismissOccurrence(joined, "a:" + T0);
    expect(state.currentAudioOwnerKey).toBe("b:" + T1);
  });
});

describe("dismissOccurrence", () => {
  it("dismissing a non-owner removes only that occurrence", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const result = dismissOccurrence(state, "b:" + T1);
    expect(result.activeDue.map((o) => o.definitionId)).toEqual(["a"]);
    expect(result.currentAudioOwnerKey).toBe("a:" + T0);
  });

  it("dismissing the owner promotes the next eligible occurrence", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const result = dismissOccurrence(state, "a:" + T0);
    expect(result.activeDue.map((o) => o.definitionId)).toEqual(["b"]);
    expect(result.currentAudioOwnerKey).toBe("b:" + T1);
  });

  it("dismissing the final occurrence leaves a coherent empty state", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    const result = dismissOccurrence(state, "a:" + T0);
    expect(result.activeDue).toEqual([]);
    expect(result.currentAudioOwnerKey).toBeNull();
  });

  it("is a no-op for an occurrence key that isn't active", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    const result = dismissOccurrence(state, "does-not-exist");
    expect(result).toBe(state);
  });

  it("retains the dismissed key in audioAttemptedKeys (permanently unique, cannot legitimately re-enter)", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    const result = dismissOccurrence(state, "a:" + T0);
    expect(result.audioAttemptedKeys.has("a:" + T0)).toBe(true);
  });
});

describe("dismissAll", () => {
  it("clears active occurrences and audio ownership coherently", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const result = dismissAll(state);
    expect(result.activeDue).toEqual([]);
    expect(result.currentAudioOwnerKey).toBeNull();
    expect(result.audioAttemptedKeys.size).toBe(0);
  });

  it("is a no-op for an already-empty state", () => {
    const state = createInitialRingingCoordinatorState();
    expect(dismissAll(state)).toBe(state);
  });
});

describe("Dismiss All via looped dismissOccurrence (Phase 7C2.4 bug regression — this is what useAlarmRuntime's dismissAll actually composes, not the blanket dismissAll above, per planDismissAll's own snapshot-safety doc comment)", () => {
  const T2 = Date.UTC(2026, 5, 15, 9, 2, 0); // 09:02

  function dismissSnapshot(state: RingingCoordinatorState, keys: readonly string[]): RingingCoordinatorState {
    return keys.reduce((next, key) => dismissOccurrence(next, key), state);
  }

  it("Case 1 — A+B snapshot, both dismissed, final active is empty", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const targets = planDismissAll(state).map((t) => t.occurrenceKey);
    const result = dismissSnapshot(state, targets);
    expect(result.activeDue).toEqual([]);
    expect(result.currentAudioOwnerKey).toBeNull();
  });

  it("Case 2 — a concurrent C not in the click-time snapshot survives", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const targets = planDismissAll(state).map((t) => t.occurrenceKey); // snapshot taken before C exists
    const withC = reconcileDue(state, [makeDue("c", T2, { soundId: "chime" })]);
    const result = dismissSnapshot(withC, targets);
    expect(result.activeDue.map((o) => o.definitionId)).toEqual(["c"]);
  });

  it("Case 3 — A owns audio, B queued, Dismiss All leaves owner null", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell", ringDuration: "30s" }),
      makeDue("b", T1, { soundId: "digital", ringDuration: "30s" }),
    ]);
    expect(state.currentAudioOwnerKey).toBe("a:" + T0); // A owns, B queued
    const targets = planDismissAll(state).map((t) => t.occurrenceKey);
    const result = dismissSnapshot(state, targets);
    expect(result.currentAudioOwnerKey).toBeNull();
    expect(result.activeDue).toEqual([]);
  });

  it("Case 4 — A Until Stopped owns audio, B queued, Dismiss All leaves owner null", () => {
    const activated = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell", ringDuration: "until-stopped" }),
    ]);
    const state = reconcileDue(activated, [makeDue("b", T1, { soundId: "digital" })]);
    expect(state.currentAudioOwnerKey).toBe("a:" + T0);
    const targets = planDismissAll(state).map((t) => t.occurrenceKey);
    const result = dismissSnapshot(state, targets);
    expect(result.currentAudioOwnerKey).toBeNull();
    expect(result.activeDue).toEqual([]);
  });

  it("Case 5 — A and B already silent after natural completion, Dismiss All still clears both", () => {
    let state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell", ringDuration: "10s" }),
      makeDue("b", T1, { soundId: "digital", ringDuration: "10s" }),
    ]);
    state = audioTurnFinished(state, "a:" + T0);
    state = audioTurnFinished(state, "b:" + T1);
    expect(state.currentAudioOwnerKey).toBeNull();
    const targets = planDismissAll(state).map((t) => t.occurrenceKey);
    const result = dismissSnapshot(state, targets);
    expect(result.activeDue).toEqual([]);
  });

  it("Case 6 — individual Dismiss of A leaves B active with correct ownership (unchanged behavior)", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const result = dismissOccurrence(state, "a:" + T0);
    expect(result.activeDue.map((o) => o.definitionId)).toEqual(["b"]);
    expect(result.currentAudioOwnerKey).toBe("b:" + T1);
  });

  it("Case 7 — after Dismiss All, neither A nor B can immediately reappear on the next reconciliation (acknowledgement must be reflected before re-checking due-ness — verified at the useAlarms persistence boundary in alarm-list.test.ts; here confirming the coordinator side never re-adds a key still in audioAttemptedKeys even if resolveDueItems mistakenly reported it again)", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const targets = planDismissAll(state).map((t) => t.occurrenceKey);
    const dismissed = dismissSnapshot(state, targets);
    // Simulates the exact failure mode this bug produced: a stale persisted
    // list still reports A as due (its acknowledgement was lost) — even in
    // that scenario, A is re-added silently, never re-promoted, since its
    // key is still in audioAttemptedKeys from its original activation.
    const reconciledAgain = reconcileDue(dismissed, [makeDue("a", T0, { soundId: "bell" })]);
    expect(reconciledAgain.currentAudioOwnerKey).toBeNull();
  });
});

describe("audioTurnFinished", () => {
  it("a stale/non-owner key does not disturb the real current owner", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const result = audioTurnFinished(state, "b:" + T1); // b is not the owner (a is)
    expect(result).toBe(state);
    expect(result.currentAudioOwnerKey).toBe("a:" + T0);
  });

  it("a key that never existed at all does not disturb the current owner", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    const result = audioTurnFinished(state, "phantom:123");
    expect(result).toBe(state);
  });

  it("the current owner's completion promotes correctly", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const result = audioTurnFinished(state, "a:" + T0);
    expect(result.currentAudioOwnerKey).toBe("b:" + T1);
    expect(result.activeDue.map((o) => o.definitionId)).toEqual(["a", "b"]); // a still active
  });

  it("never removes the completed occurrence from activeDue", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    const result = audioTurnFinished(state, "a:" + T0);
    expect(result.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + T0]);
  });
});

describe("attempted-key guarantee", () => {
  it("an already-attempted occurrence is never promoted again, even across many reconcile/dismiss cycles", () => {
    let state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    state = audioTurnFinished(state, "a:" + T0);
    for (let i = 0; i < 5; i++) {
      state = reconcileDue(state, [makeDue("a", T0, { soundId: "bell" })]);
    }
    expect(state.currentAudioOwnerKey).toBeNull();
    expect(state.activeDue).toHaveLength(1);
  });
});

describe("reconcileAlarmRuntime (Phase 7C2.2)", () => {
  const RUNTIME_TIME_ZONE = "UTC";
  const DUE_AT = Date.UTC(2026, 5, 15, 9, 0, 0); // 09:00 UTC

  function dailyDefinition(id: string, overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
    return makeDefinition(id, {
      createdAt: Date.UTC(2026, 5, 1, 0, 0, 0),
      recurrence: { type: "daily", hour: 9, minute: 0 },
      ...overrides,
    });
  }

  it("activates a due definition and selects it as audio owner", () => {
    const state = reconcileAlarmRuntime(
      createInitialRingingCoordinatorState(),
      [dailyDefinition("a", { soundId: "bell" })],
      DUE_AT,
      RUNTIME_TIME_ZONE,
    );
    expect(state.activeDue.map((o) => o.definitionId)).toEqual(["a"]);
    expect(state.currentAudioOwnerKey).not.toBeNull();
  });

  it("repeated reconciliation across several ticks does not duplicate the occurrence", () => {
    const definitions = [dailyDefinition("a", { soundId: "bell" })];
    let state = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), definitions, DUE_AT, RUNTIME_TIME_ZONE);
    state = reconcileAlarmRuntime(state, definitions, DUE_AT + 1000, RUNTIME_TIME_ZONE);
    state = reconcileAlarmRuntime(state, definitions, DUE_AT + 2000, RUNTIME_TIME_ZONE);
    expect(state.activeDue).toHaveLength(1);
  });

  it("multiple simultaneously-due definitions all become active", () => {
    const state = reconcileAlarmRuntime(
      createInitialRingingCoordinatorState(),
      [dailyDefinition("a", { soundId: "bell" }), dailyDefinition("b", { soundId: "digital" })],
      DUE_AT,
      RUNTIME_TIME_ZONE,
    );
    expect(state.activeDue).toHaveLength(2);
  });

  it("a disabled definition never activates", () => {
    const state = reconcileAlarmRuntime(
      createInitialRingingCoordinatorState(),
      [dailyDefinition("a", { enabled: false, soundId: "bell" })],
      DUE_AT,
      RUNTIME_TIME_ZONE,
    );
    expect(state.activeDue).toHaveLength(0);
  });

  it("an already-acknowledged occurrence does not reconstruct within grace (fresh coordinator, as after reload)", () => {
    const occurrenceKey = `a:${DUE_AT}`;
    const state = reconcileAlarmRuntime(
      createInitialRingingCoordinatorState(),
      [dailyDefinition("a", { soundId: "bell", lastHandledOccurrenceKey: occurrenceKey })],
      DUE_AT + 60_000,
      RUNTIME_TIME_ZONE,
    );
    expect(state.activeDue).toHaveLength(0);
  });

  it("an unacknowledged occurrence within grace activates on a fresh coordinator state (simulated reload)", () => {
    const state = reconcileAlarmRuntime(
      createInitialRingingCoordinatorState(),
      [dailyDefinition("a", { soundId: "bell" })],
      DUE_AT + 60_000, // 1 minute later, still within the 5-minute grace window
      RUNTIME_TIME_ZONE,
    );
    expect(state.activeDue).toHaveLength(1);
  });

  it("a definition beyond the grace window does not activate (missed, not due)", () => {
    const state = reconcileAlarmRuntime(
      createInitialRingingCoordinatorState(),
      [dailyDefinition("a", { soundId: "bell" })],
      DUE_AT + 10 * 60_000, // 10 minutes later, beyond the 5-minute grace window
      RUNTIME_TIME_ZONE,
    );
    expect(state.activeDue).toHaveLength(0);
    expect(state.currentAudioOwnerKey).toBeNull();
  });

  it("repeated reconciliation of a beyond-grace (missed) definition never activates or churns state", () => {
    const definitions = [dailyDefinition("a", { soundId: "bell" })];
    let state = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), definitions, DUE_AT + 10 * 60_000, RUNTIME_TIME_ZONE);
    state = reconcileAlarmRuntime(state, definitions, DUE_AT + 11 * 60_000, RUNTIME_TIME_ZONE);
    expect(state.activeDue).toHaveLength(0);
  });

  it("a clock rollback does not remove an already-active occurrence", () => {
    const definitions = [dailyDefinition("a", { soundId: "bell" })];
    let state = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), definitions, DUE_AT, RUNTIME_TIME_ZONE);
    state = reconcileAlarmRuntime(state, definitions, DUE_AT - 60_000, RUNTIME_TIME_ZONE); // clock moved backward
    expect(state.activeDue).toHaveLength(1);
  });

  it("disabling a definition after its occurrence is active does not remove the current active occurrence", () => {
    const initial = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [dailyDefinition("a", { soundId: "bell" })], DUE_AT, RUNTIME_TIME_ZONE);
    const afterDisable = reconcileAlarmRuntime(
      initial,
      [dailyDefinition("a", { soundId: "bell", enabled: false })],
      DUE_AT + 1000,
      RUNTIME_TIME_ZONE,
    );
    expect(afterDisable.activeDue).toHaveLength(1);
  });

  it("deleting a definition after its occurrence is active does not remove the current active occurrence", () => {
    const initial = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [dailyDefinition("a", { soundId: "bell" })], DUE_AT, RUNTIME_TIME_ZONE);
    const afterDelete = reconcileAlarmRuntime(initial, [], DUE_AT + 1000, RUNTIME_TIME_ZONE); // "a" no longer exists in definitions
    expect(afterDelete.activeDue).toHaveLength(1);
  });

  it("a recurrence/time edit does not retroactively remove the current active occurrence", () => {
    const initial = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [dailyDefinition("a", { soundId: "bell" })], DUE_AT, RUNTIME_TIME_ZONE);
    const edited = dailyDefinition("a", {
      soundId: "bell",
      recurrence: { type: "daily", hour: 20, minute: 0 },
      scheduleEffectiveFrom: DUE_AT + 500,
    });
    const afterEdit = reconcileAlarmRuntime(initial, [edited], DUE_AT + 1000, RUNTIME_TIME_ZONE);
    expect(afterEdit.activeDue).toHaveLength(1);
  });

  // Phase 7E.6 audit — the disable/delete/edit-while-active mechanism above
  // is proven exclusively with `kind: "alarm"` fixtures (dailyDefinition's
  // own default). Nothing in reconcileDue/toActiveOccurrence branches on
  // kind (confirmed by inspection — kind is only ever copied through), but
  // no existing test exercised the identical invariant with an explicit
  // Reminder definition. This closes that labeling gap directly rather than
  // resting on kind-agnosticism alone.
  it("Phase 7E.6 — disabling, deleting, and editing a Reminder definition after its occurrence is active does not remove the current active occurrence", () => {
    const reminder = dailyDefinition("r", { kind: "reminder", label: "Call John", soundId: "bell" });
    const initial = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [reminder], DUE_AT, RUNTIME_TIME_ZONE);
    expect(initial.activeDue).toHaveLength(1);
    expect(initial.activeDue[0].kind).toBe("reminder");

    const afterDisable = reconcileAlarmRuntime(initial, [dailyDefinition("r", { kind: "reminder", label: "Call John", enabled: false })], DUE_AT + 1000, RUNTIME_TIME_ZONE);
    expect(afterDisable.activeDue).toHaveLength(1);
    expect(afterDisable.activeDue[0].label).toBe("Call John"); // snapshot unchanged

    const afterDelete = reconcileAlarmRuntime(afterDisable, [], DUE_AT + 2000, RUNTIME_TIME_ZONE);
    expect(afterDelete.activeDue).toHaveLength(1);

    const edited = dailyDefinition("r", {
      kind: "reminder",
      label: "Call John's office instead", // message edit, while active
      recurrence: { type: "daily", hour: 20, minute: 0 },
      scheduleEffectiveFrom: DUE_AT + 2500,
    });
    const afterEdit = reconcileAlarmRuntime(afterDelete, [edited], DUE_AT + 3000, RUNTIME_TIME_ZONE);
    expect(afterEdit.activeDue).toHaveLength(1);
    expect(afterEdit.activeDue[0].label).toBe("Call John"); // still the original snapshot, never the edited message
  });

  // Phase 7E.6 audit — every existing "survives deletion/disable" test uses
  // a single active definition. This proves the union-merge has no
  // cross-item coupling: deleting one of two simultaneously-active
  // occurrences leaves the other not just present but still correctly
  // re-confirmed as due on continued ticks (not a one-shot survival).
  it("Phase 7E.6 — deleting one of two simultaneously-active occurrences (mixed kind) does not disturb the other, across continued ticks", () => {
    const alarm = dailyDefinition("a", { kind: "alarm", soundId: "bell" });
    const reminder = dailyDefinition("r", { kind: "reminder", label: "Still here", soundId: "chime" });
    const initial = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [alarm, reminder], DUE_AT, RUNTIME_TIME_ZONE);
    expect(initial.activeDue.map((o) => o.definitionId).sort()).toEqual(["a", "r"]);

    // "a" is deleted; "r" is the only survivor in the definitions list from here on.
    let state = reconcileAlarmRuntime(initial, [reminder], DUE_AT + 1000, RUNTIME_TIME_ZONE);
    expect(state.activeDue.map((o) => o.definitionId).sort()).toEqual(["a", "r"]); // "a" still active (never removed except via dismiss)

    // Further ticks continue to correctly re-confirm "r" without disturbing "a"'s surviving entry.
    state = reconcileAlarmRuntime(state, [reminder], DUE_AT + 2000, RUNTIME_TIME_ZONE);
    state = reconcileAlarmRuntime(state, [reminder], DUE_AT + 3000, RUNTIME_TIME_ZONE);
    expect(state.activeDue).toHaveLength(2);
    expect(state.activeDue.find((o) => o.definitionId === "r")?.label).toBe("Still here");
  });

  it("enable -> disable -> enable within the same grace window resolves the identical occurrence, never a duplicate (Phase 7C2.5 audit)", () => {
    // lastHandledOccurrenceKey is untouched by either setEnabled call (see
    // scheduled-item.ts's own doc comment), so disabling/re-enabling never
    // perturbs which occurrence due-resolution finds — this test proves
    // that holds through the coordinator's own union-by-key reconciliation
    // too, not only at the pure due-resolution layer.
    const enabled = dailyDefinition("a", { soundId: "bell", enabled: true });
    const afterEnable = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [enabled], DUE_AT + 60_000, RUNTIME_TIME_ZONE);
    expect(afterEnable.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + DUE_AT]);

    const disabled = dailyDefinition("a", { soundId: "bell", enabled: false });
    const afterDisable = reconcileAlarmRuntime(afterEnable, [disabled], DUE_AT + 90_000, RUNTIME_TIME_ZONE);
    expect(afterDisable.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + DUE_AT]); // still active this session — disabling isn't Dismiss

    const reEnabled = dailyDefinition("a", { soundId: "bell", enabled: true });
    const afterReEnable = reconcileAlarmRuntime(afterDisable, [reEnabled], DUE_AT + 120_000, RUNTIME_TIME_ZONE);
    expect(afterReEnable.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + DUE_AT]); // same key — no duplicate
    expect(afterReEnable.activeDue).toHaveLength(1);
  });

  it("enable -> disable -> enable on a fresh coordinator (simulated reload) still resolves the identical occurrence, not a duplicate", () => {
    // The disable/re-enable toggle happens entirely in *persisted*
    // definitions here (no prior in-memory activeDue carried over) —
    // proving the same identity/no-duplicate guarantee from cold, not only
    // when the occurrence was already active in memory.
    const disabled = dailyDefinition("a", { soundId: "bell", enabled: false });
    const stillDisabled = reconcileAlarmRuntime(createInitialRingingCoordinatorState(), [disabled], DUE_AT + 60_000, RUNTIME_TIME_ZONE);
    expect(stillDisabled.activeDue).toHaveLength(0);

    const reEnabled = dailyDefinition("a", { soundId: "bell", enabled: true });
    const afterReEnable = reconcileAlarmRuntime(stillDisabled, [reEnabled], DUE_AT + 90_000, RUNTIME_TIME_ZONE);
    expect(afterReEnable.activeDue.map((o) => o.occurrenceKey)).toEqual(["a:" + DUE_AT]);
    expect(afterReEnable.activeDue).toHaveLength(1);
  });
});

describe("planDismissOccurrence (Phase 7C2.2)", () => {
  it("returns null for an occurrence that isn't active", () => {
    expect(planDismissOccurrence(createInitialRingingCoordinatorState(), "missing:123")).toBeNull();
  });

  it("returns the owning definitionId for an active occurrence", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [makeDue("a", T0, { soundId: "bell" })]);
    expect(planDismissOccurrence(state, "a:" + T0)).toEqual({ definitionId: "a" });
  });
});

describe("planDismissAll (Phase 7C2.2)", () => {
  it("returns acknowledgement targets for exactly the active snapshot", () => {
    const state = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    expect(planDismissAll(state)).toEqual([
      { definitionId: "a", occurrenceKey: "a:" + T0 },
      { definitionId: "b", occurrenceKey: "b:" + T1 },
    ]);
  });

  it("returns an empty list for an empty state", () => {
    expect(planDismissAll(createInitialRingingCoordinatorState())).toEqual([]);
  });

  it("a snapshot taken before C becomes due never includes C, even if C is reconciled into a later state derived from the same snapshot", () => {
    const snapshot = reconcileDue(createInitialRingingCoordinatorState(), [
      makeDue("a", T0, { soundId: "bell" }),
      makeDue("b", T1, { soundId: "digital" }),
    ]);
    const plan = planDismissAll(snapshot);
    expect(plan.some((entry) => entry.definitionId === "c")).toBe(false);

    // Simulate the exact orchestration the hook performs: apply the plan's
    // removals via dismissOccurrence against whatever the *latest* state is
    // — here, a state where C has already joined concurrently. C must
    // survive, since it was never part of the plan.
    const conflictingLatestState = reconcileDue(snapshot, [makeDue("c", T1 + 1000, { soundId: "chime" })]);
    let applied = conflictingLatestState;
    for (const { occurrenceKey } of plan) {
      applied = dismissOccurrence(applied, occurrenceKey);
    }
    expect(applied.activeDue.map((o) => o.definitionId)).toEqual(["c"]);
  });
});
