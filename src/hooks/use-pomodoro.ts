"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  beginNextPhase,
  clampPlan,
  configurePlan,
  createPomodoroState,
  DEFAULT_RESOLVED_PLAN,
  endSession,
  getRemainingMs,
  pausePomodoro,
  plansEqual,
  resolveStoredAutoStart,
  resolveStoredPlanValue,
  restartSession,
  resumePomodoro,
  skipPhase,
  startSession,
  tickPomodoro,
  type PomodoroPlan,
  type PomodoroState,
  type PresetId,
  type ResolvedPlan,
} from "@/lib/timing/pomodoro";
import {
  idleClockSnapshot,
  idleClockSubscribe,
  serverClockSnapshot,
  sharedClockStore,
} from "@/lib/timing/clock-store";
import { isPomodoroSessionStart } from "@/lib/analytics/timer-start";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";
import { createPersistedJsonPreferenceStore } from "./persisted-json-preference-store";
import { createPersistedPreferenceStore } from "./persisted-preference-store";

// Hydration-safe persisted preferences — the same useSyncExternalStore
// pattern every other saved preference in this app uses (see
// persisted-preference-store.ts). The server render and the client's
// hydrating render both see the defaults (Classic, auto-start off); the
// saved values arrive in the re-render straight after hydration. The
// previous implementation read localStorage inside useState initializers,
// so the hydrating render already used the saved values: a saved Custom
// plan rendered the plan editor the server HTML didn't have (React
// hydration error #418), and a saved Deep Work plan or auto-start "on"
// silently left the server's Classic/Off markup on screen (React doesn't
// patch mismatched attributes) while the engine used the saved plan.
// Written only on explicit user action (selectPreset / toggleAutoStart),
// keys and stored formats unchanged — existing saved preferences carry over.

// Stored flat ({ presetId, focusMs, ... }) — the existing on-disk format.
type StoredPlanValue = { presetId: PresetId } & PomodoroPlan;

const flatten = ({ presetId, plan }: ResolvedPlan): StoredPlanValue => ({ presetId, ...plan });

const planStore = createPersistedJsonPreferenceStore<StoredPlanValue>(
  "igniwatch-pomodoro-plan",
  (raw) => flatten(resolveStoredPlanValue(raw)),
  flatten(DEFAULT_RESOLVED_PLAN),
);
const autoStartStore = createPersistedPreferenceStore<"on" | "off">(
  "igniwatch-pomodoro-autostart",
  (raw) => (resolveStoredAutoStart(raw) ? "on" : "off"),
  "off",
);

export function usePomodoro() {
  const [stored, commitPlan] = planStore.useStoredValue();
  const { presetId, ...plan } = stored;
  const [autoStartValue, commitAutoStart] = autoStartStore.useStoredValue();
  const autoStart = autoStartValue === "on";
  const [state, setState] = useState<PomodoroState>(() => createPomodoroState(plan));

  // Before a session starts, the engine follows the saved plan — this is
  // how the plan restored right after hydration (or a preset the user
  // picks) reaches it. Adjusted during render, like the tick below;
  // value-compared, so it settles after one update. Never touches a
  // session in progress.
  if (state.status === "configuring" && !plansEqual(state.plan, plan)) {
    setState(configurePlan(state, plan));
  }

  const isRunning = state.status === "running";

  const now = useSyncExternalStore(
    isRunning ? sharedClockStore.subscribe : idleClockSubscribe,
    isRunning ? sharedClockStore.getSnapshot : idleClockSnapshot,
    serverClockSnapshot,
  );

  // Same "adjust state during render" pattern as useCountdown — tickPomodoro
  // returns the *same* object reference when nothing has changed (whether
  // because the deadline hasn't passed, or because auto-start is off and
  // the resolved awaiting-start phase is already reflected), so this only
  // actually calls setState on the render where something genuinely
  // changed. See docs/ARCHITECTURE.md, "Timing engine principles".
  const tickedState = isRunning ? tickPomodoro(state, now, autoStart) : state;
  if (tickedState !== state) {
    setState(tickedState);
  }

  // The engine picks the new plan up via the render-time sync above.
  const selectPreset = useCallback(
    (id: PresetId, presetPlan: PomodoroPlan) => {
      commitPlan({ presetId: id, ...clampPlan(presetPlan) });
    },
    [commitPlan],
  );

  // Owner analytics: one start per new session (Start, or Restart for a
  // fresh session). Resume, Skip, the next phase (by hand or auto-start)
  // and End never count. Decided from the status the user acted on.
  const start = useCallback(() => {
    const timestamp = Date.now();
    if (isPomodoroSessionStart("start", state.status)) sendAnalyticsEvent({ tool: "pomodoro", kind: "action" });
    setState((s) => startSession(s, timestamp));
  }, [state.status]);

  const pause = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => pausePomodoro(s, timestamp));
  }, []);

  const resume = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => resumePomodoro(s, timestamp));
  }, []);

  const beginNext = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => beginNextPhase(s, timestamp));
  }, []);

  const skip = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => skipPhase(s, timestamp, autoStart));
  }, [autoStart]);

  const end = useCallback(() => setState((s) => endSession(s)), []);

  const restart = useCallback(() => {
    const timestamp = Date.now();
    if (isPomodoroSessionStart("restart", tickedState.status)) sendAnalyticsEvent({ tool: "pomodoro", kind: "action" });
    setState((s) => restartSession(s, timestamp));
  }, [tickedState.status]);

  const toggleAutoStart = useCallback(() => commitAutoStart(autoStart ? "off" : "on"), [autoStart, commitAutoStart]);

  return {
    status: tickedState.status,
    phase: tickedState.phase,
    plan: tickedState.plan,
    presetId,
    focusPeriodsElapsed: tickedState.focusPeriodsElapsed,
    completedFocusSessions: tickedState.completedFocusSessions,
    remainingMs: getRemainingMs(tickedState, now),
    /** Local-clock deadline while running, else null — the stable value live sharing syncs on. */
    targetEndAt: tickedState.targetEndAt,
    autoStart,
    toggleAutoStart,
    selectPreset,
    start,
    pause,
    resume,
    beginNext,
    skip,
    end,
    restart,
  };
}
