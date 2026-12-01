"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  beginNextPhase,
  configurePlan,
  createPomodoroState,
  endSession,
  getRemainingMs,
  pausePomodoro,
  resolveStoredAutoStart,
  resolveStoredPlan,
  restartSession,
  resumePomodoro,
  skipPhase,
  startSession,
  tickPomodoro,
  type PomodoroPlan,
  type PomodoroState,
  type PresetId,
} from "@/lib/timing/pomodoro";
import {
  idleClockSnapshot,
  idleClockSubscribe,
  serverClockSnapshot,
  sharedClockStore,
} from "@/lib/timing/clock-store";

const AUTO_START_STORAGE_KEY = "igniwatch-pomodoro-autostart";
const PLAN_STORAGE_KEY = "igniwatch-pomodoro-plan";

function readStoredAutoStart(): boolean {
  if (typeof window === "undefined") return resolveStoredAutoStart(null);
  try {
    return resolveStoredAutoStart(window.localStorage.getItem(AUTO_START_STORAGE_KEY));
  } catch {
    return resolveStoredAutoStart(null);
  }
}

function readStoredPlan(): { presetId: PresetId; plan: PomodoroPlan } {
  if (typeof window === "undefined") return resolveStoredPlan(null);
  try {
    return resolveStoredPlan(window.localStorage.getItem(PLAN_STORAGE_KEY));
  } catch {
    return resolveStoredPlan(null);
  }
}

export function usePomodoro() {
  const [{ presetId, plan }, setStoredPlan] = useState(readStoredPlan);
  const [state, setState] = useState<PomodoroState>(() => createPomodoroState(plan));
  const [autoStart, setAutoStartState] = useState<boolean>(readStoredAutoStart);

  const isRunning = state.status === "running";

  const now = useSyncExternalStore(
    isRunning ? sharedClockStore.subscribe : idleClockSubscribe,
    isRunning ? sharedClockStore.getSnapshot : idleClockSnapshot,
    serverClockSnapshot,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(AUTO_START_STORAGE_KEY, autoStart ? "on" : "off");
    } catch {
      // Storage unavailable — the preference just won't persist across visits.
    }
  }, [autoStart]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify({ presetId, ...plan }));
    } catch {
      // Same graceful degradation as above.
    }
  }, [presetId, plan]);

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

  const selectPreset = useCallback((id: PresetId, presetPlan: PomodoroPlan) => {
    setStoredPlan({ presetId: id, plan: presetPlan });
    setState((s) => configurePlan(s, presetPlan));
  }, []);

  const start = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => startSession(s, timestamp));
  }, []);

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
    setState((s) => restartSession(s, timestamp));
  }, []);

  const toggleAutoStart = useCallback(() => setAutoStartState((value) => !value), []);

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
