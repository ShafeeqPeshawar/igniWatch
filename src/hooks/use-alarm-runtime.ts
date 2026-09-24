"use client";

import { useCallback, useEffect, useState } from "react";
import { useAlarms } from "./use-alarms";
import { publishActiveOccurrenceKeys } from "./use-active-occurrence-keys";
import {
  audioTurnFinished as coordinatorAudioTurnFinished,
  createInitialRingingCoordinatorState,
  dismissOccurrence as coordinatorDismissOccurrence,
  planDismissAll,
  planDismissOccurrence,
  reconcileAlarmRuntime,
  type RingingCoordinatorState,
} from "@/lib/scheduling/ringing-coordinator";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";

type ReconciliationInputs = {
  now: number;
  definitions: readonly ScheduledItemDefinition[];
  localTimeZone: string;
};

type RuntimeState = {
  inputs: ReconciliationInputs | null;
  coordinatorState: RingingCoordinatorState;
};

function createInitialRuntimeState(): RuntimeState {
  return { inputs: null, coordinatorState: createInitialRingingCoordinatorState() };
}

/**
 * Phase 7C2.2 — the alarm ringing runtime. Owns the in-memory
 * `RingingCoordinatorState` and drives it from the existing shared alarm
 * definitions (`useAlarms`) and the existing shared wall clock, entirely
 * through the already-approved pure functions in `lib/scheduling` — this
 * hook contains no scheduling logic of its own, only orchestration and the
 * one imperative persistence side effect Dismiss requires.
 *
 * **Must be called from exactly one place** — `AlarmRuntimeHost`, mounted
 * once at the root layout (`src/app/layout.tsx`) so reconciliation and
 * (from Phase 7C2.3 onward) the ringing surface survive navigation between
 * igniWatch routes, not only while `/alarms` itself is open. Coordinator
 * state lives in a plain `useState` here, not a module-level store like
 * `useAlarms`'s own `cachedAlarms`: nothing else needs to read it yet (no
 * ringing UI exists until 7C2.3), and when that UI is built, the simplest
 * correct design is for it to receive this hook's return value as props
 * from the same host component, not to call this hook a second time.
 *
 * `useAlarms()` is called here too — safely, since its `cachedAlarms`/
 * `commitAlarms` are already module-level (see that hook's own doc
 * comment): this call and any other `useAlarms()` call elsewhere (e.g.
 * `AlarmsApp`) share the exact same underlying data, never a divergent
 * second copy.
 *
 * **Dismiss ordering, deliberate:** both `dismissOccurrence` and
 * `dismissAll` below persist acknowledgement *before* applying the pure
 * coordinator removal. If the coordinator removal happened first, there
 * would be a real window in which a reconciliation pass could still see
 * the occurrence as due (`lastHandledOccurrenceKey` not yet persisted) and
 * union it right back into `activeDue`. Acknowledging first means any
 * reconciliation that follows already excludes it via `resolveDueItems`,
 * so the coordinator transition can never race a re-add. The coordinator
 * removal itself is always applied through `setCoordinatorState`'s
 * *functional* updater form (never a pre-computed replacement state), so
 * it's always re-derived against whatever the true latest coordinator
 * state is, never a potentially-stale closure snapshot.
 *
 * **Dismiss All snapshot safety:** the acknowledgement targets are decided
 * once, via `planDismissAll(coordinatorState)`, against the state as
 * rendered — never re-read after persistence starts. An occurrence that
 * only becomes due *after* this snapshot was taken is never included and
 * is never touched by the subsequent removal loop, so it survives. See
 * `planDismissAll`'s own doc comment in `ringing-coordinator.ts` for the
 * full reasoning.
 *
 * **Dismiss All persistence, fixed (Phase 7C2.4 bug fix):** `dismissAll`
 * persists every target with exactly ONE `alarms.acknowledgeOccurrences(...)`
 * call, never a loop of the single-target `acknowledgeOccurrence`. The
 * loop form was a real, shipped bug: `acknowledgeOccurrence` is a
 * `useCallback` closing over one render's `alarms` snapshot, so calling it
 * twice synchronously in a `for` loop used the *same* stale snapshot both
 * times — the second call's `commitAlarms` overwrote the first, silently
 * discarding whichever target was processed first. `acknowledgeOccurrences`
 * avoids this entirely by computing the whole batch in one pure,
 * correctly-threaded pass (`acknowledgeOccurrencesInList`) before ever
 * calling `commitAlarms`.
 */
export function useAlarmRuntime() {
  const alarms = useAlarms();
  const { now, alarms: definitions, localTimeZone } = alarms;

  const [runtimeState, setRuntimeState] = useState<RuntimeState>(createInitialRuntimeState);

  // Reconciles whenever the wall-clock tick (1Hz, via the existing shared
  // wallClockStore inside useAlarms), the alarm list, or the device
  // timezone actually changes since the last render — compared directly
  // here, in the render body, against the previous inputs held in state
  // (never a ref: this codebase's lint config forbids reading `.current`
  // during render, since it's unsafe under future compiler-memoized
  // rendering — state, unlike refs, is always safe to read during render).
  // This is React's own documented "adjust state while rendering" pattern
  // (calling setState synchronously during render when a real input change
  // is detected: https://react.dev/learn/you-might-not-need-an-effect),
  // deliberately *not* a `useEffect`: reconciliation needs the *previous*
  // coordinator state to decide what to union in (`reconcileAlarmRuntime`
  // is a fold, not a pure per-render derivation), which
  // `react-hooks/set-state-in-effect` correctly flags as unsafe to do
  // synchronously inside an effect body — the render-time comparison below
  // avoids that entirely, and avoids the wasted extra paint a
  // useEffect-based version would cost. `now === 0` is the pre-hydration
  // sentinel (see clock-store.ts) — nothing to reconcile yet. Never
  // removes anything here — `reconcileAlarmRuntime` only ever unions in
  // newly-due occurrences; only explicit Dismiss (below) ever removes one.
  // Missed occurrences are resolved internally by `resolveDueItems` but
  // deliberately discarded — Phase 7D owns missed UI/acknowledgement.
  const { inputs: previousInputs, coordinatorState } = runtimeState;
  const inputsChanged =
    now !== 0 &&
    (previousInputs === null ||
      previousInputs.now !== now ||
      previousInputs.definitions !== definitions ||
      previousInputs.localTimeZone !== localTimeZone);

  if (inputsChanged) {
    const reconciled = reconcileAlarmRuntime(coordinatorState, definitions, now, localTimeZone);
    const nextInputs = { now, definitions, localTimeZone };
    // Only replace `coordinatorState` when the pure transition actually
    // produced a different one — `reconcileAlarmRuntime` returns the same
    // reference when nothing changed (e.g. a routine tick with nothing due).
    setRuntimeState(reconciled === coordinatorState ? { inputs: nextInputs, coordinatorState } : { inputs: nextInputs, coordinatorState: reconciled });
  }

  // Phase 7D.1 fix — publishes the current activeDue occurrence keys to
  // the read-only cross-tree mirror `/alarms`'s presentation layer
  // consumes (see use-active-occurrence-keys.ts's own doc comment for the
  // full rationale). A plain "sync a derived value to an external store"
  // effect, not the "adjust React state" pattern the render-time block
  // above deliberately avoids putting in an effect — this calls an
  // ordinary external function, never a React state setter, so
  // react-hooks/set-state-in-effect does not apply. Keyed on
  // `coordinatorState.activeDue` specifically (not the whole
  // coordinatorState): that array's own reference is only ever rebuilt by
  // `reconcileDue`/`dismissOccurrence`/`dismissAll` when membership
  // genuinely changes (audio-ownership-only transitions never touch it),
  // and `publishActiveOccurrenceKeys` itself additionally no-ops on an
  // unchanged key set — two independent layers preventing a meaningless
  // publish/re-render on a routine 1Hz tick. Timing is safe by a wide
  // margin: this effect runs within the same commit that changed
  // `activeDue` (at most a frame or two of latency), while the condition
  // it exists to prevent (a row reading this occurrence as "missed")
  // cannot occur until 5 minutes have passed — an effect-flush delay of
  // milliseconds can never coincide with a 5-minute-wide window.
  useEffect(() => {
    publishActiveOccurrenceKeys(new Set(coordinatorState.activeDue.map((occurrence) => occurrence.occurrenceKey)));
  }, [coordinatorState.activeDue]);

  const dismissOccurrence = useCallback(
    (occurrenceKey: string) => {
      const plan = planDismissOccurrence(runtimeState.coordinatorState, occurrenceKey);
      if (!plan) return;
      alarms.acknowledgeOccurrence(plan.definitionId, occurrenceKey);
      setRuntimeState((latest) => ({ ...latest, coordinatorState: coordinatorDismissOccurrence(latest.coordinatorState, occurrenceKey) }));
    },
    [runtimeState, alarms],
  );

  const dismissAll = useCallback(() => {
    const targets = planDismissAll(runtimeState.coordinatorState);
    // Batched into one `acknowledgeOccurrences` call — calling the
    // single-target `acknowledgeOccurrence` once per target in a loop was
    // the actual Dismiss All bug: each call closed over the same pre-loop
    // `alarms` snapshot, so only the last call's persistence write stuck,
    // silently losing every earlier target's acknowledgement (see
    // `useAlarms.acknowledgeOccurrences`'s own doc comment).
    alarms.acknowledgeOccurrences(targets.map(({ definitionId, occurrenceKey }) => ({ id: definitionId, occurrenceKey })));
    setRuntimeState((latest) => {
      let next = latest.coordinatorState;
      for (const { occurrenceKey } of targets) {
        next = coordinatorDismissOccurrence(next, occurrenceKey);
      }
      return { ...latest, coordinatorState: next };
    });
  }, [runtimeState, alarms]);

  // Phase 7C2.4 — reports that the current audio owner's session finished
  // on its own (a finite/Once ring naturally completing). Unlike
  // dismissOccurrence/dismissAll, this never persists anything (natural
  // completion never implies acknowledgement — see ringing-coordinator.ts's
  // own doc comment) and needs no pre-computed plan, so it can apply the
  // pure `audioTurnFinished` directly via a functional update — giving it a
  // stable identity (empty deps) unlike the two dismiss callbacks above,
  // which is what lets the audio bridge's effect safely omit it from its
  // own dependency array without risking a stale closure.
  const handleAudioTurnFinished = useCallback((occurrenceKey: string) => {
    setRuntimeState((latest) => ({ ...latest, coordinatorState: coordinatorAudioTurnFinished(latest.coordinatorState, occurrenceKey) }));
  }, []);

  return {
    activeDue: coordinatorState.activeDue,
    currentAudioOwnerKey: coordinatorState.currentAudioOwnerKey,
    dismissOccurrence,
    dismissAll,
    handleAudioTurnFinished,
    // Additive (Phase 7C2.3): both already computed internally via the
    // same `useAlarms()` call above, at zero extra cost — exposed so
    // `AlarmRingingSurface` can format occurrence times per the shared
    // 12/24h preference without a second `useAlarms()` call of its own.
    hourFormat: alarms.hourFormat,
    localTimeZone,
  };
}
