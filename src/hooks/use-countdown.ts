"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  configureCountdown,
  createCountdownState,
  getRemainingMs,
  pauseCountdown,
  resetCountdown,
  restartCountdown,
  resumeCountdown,
  startCountdown,
  tickCountdown,
  type CountdownState,
} from "@/lib/timing/countdown";
import {
  idleClockSnapshot,
  idleClockSubscribe,
  serverClockSnapshot,
  sharedClockStore,
} from "@/lib/timing/clock-store";
import { isCountdownRunStart } from "@/lib/analytics/timer-start";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";

export function useCountdown(initialDurationMs: number) {
  const [state, setState] = useState<CountdownState>(() => createCountdownState(initialDurationMs));
  const isRunning = state.status === "running";

  const now = useSyncExternalStore(
    isRunning ? sharedClockStore.subscribe : idleClockSubscribe,
    isRunning ? sharedClockStore.getSnapshot : idleClockSnapshot,
    serverClockSnapshot,
  );

  // Advances running -> completed the moment the deadline has passed,
  // checked during render (comparing the externally-synced `now` against
  // the deadline) rather than in a useEffect. This is the same "adjust
  // state during render" pattern the stopwatch's discrete announcements
  // use (see use-stopwatch.ts / docs/ARCHITECTURE.md) — tickCountdown
  // returns the *same* object reference when nothing changed, so this
  // setState call only actually fires on the one render where completion
  // is detected, and terminates safely (isRunning becomes false on the
  // next render, so no further ticking is attempted).
  const tickedState = isRunning ? tickCountdown(state, now) : state;
  if (tickedState !== state) {
    setState(tickedState);
  }

  const configure = useCallback((durationMs: number) => {
    setState((s) => configureCountdown(s, durationMs));
  }, []);

  // Owner analytics: Start and Restart begin a new run and count once;
  // Resume never does. Decided from the status the user acted on.
  const start = useCallback(() => {
    const timestamp = Date.now();
    if (isCountdownRunStart("start", state.status)) sendAnalyticsEvent({ tool: "countdown", kind: "action" });
    setState((s) => startCountdown(s, timestamp));
  }, [state.status]);

  const pause = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => pauseCountdown(s, timestamp));
  }, []);

  const resume = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => resumeCountdown(s, timestamp));
  }, []);

  const reset = useCallback(() => setState((s) => resetCountdown(s)), []);

  const restart = useCallback(() => {
    const timestamp = Date.now();
    if (isCountdownRunStart("restart", tickedState.status)) sendAnalyticsEvent({ tool: "countdown", kind: "action" });
    setState((s) => restartCountdown(s, timestamp));
  }, [tickedState.status]);

  return {
    status: tickedState.status,
    durationMs: tickedState.durationMs,
    remainingMs: getRemainingMs(tickedState, now),
    /** Local-clock deadline while running, else null — a stable value live sharing syncs on (remainingMs changes every frame). */
    targetEndAt: tickedState.targetEndAt,
    configure,
    start,
    pause,
    resume,
    reset,
    restart,
  };
}
