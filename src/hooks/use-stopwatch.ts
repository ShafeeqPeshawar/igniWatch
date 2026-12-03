"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import {
  createStopwatchState,
  getElapsedMs,
  pauseStopwatch,
  recordLap,
  resetStopwatch,
  resumeStopwatch,
  startStopwatch,
  type StopwatchState,
} from "@/lib/timing/stopwatch";
import {
  idleClockSnapshot,
  idleClockSubscribe,
  serverClockSnapshot,
  sharedClockStore,
} from "@/lib/timing/clock-store";
import { isStopwatchRunStart } from "@/lib/analytics/timer-start";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";

export function useStopwatch() {
  const [state, setState] = useState<StopwatchState>(createStopwatchState);
  const isRunning = state.status === "running";

  // Only subscribes to the ticking clock while running — idle/paused reads
  // a static snapshot, since getElapsedMs ignores `now` in that case anyway.
  const now = useSyncExternalStore(
    isRunning ? sharedClockStore.subscribe : idleClockSubscribe,
    isRunning ? sharedClockStore.getSnapshot : idleClockSnapshot,
    serverClockSnapshot,
  );

  // Owner analytics: a timer start is a new run only (from idle), never a
  // resume or a lap. Decided from the status the user acted on.
  const start = useCallback(() => {
    const timestamp = Date.now();
    if (isStopwatchRunStart("start", state.status)) sendAnalyticsEvent({ tool: "stopwatch", kind: "action" });
    setState((s) => startStopwatch(s, timestamp));
  }, [state.status]);

  const pause = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => pauseStopwatch(s, timestamp));
  }, []);

  const resume = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => resumeStopwatch(s, timestamp));
  }, []);

  const reset = useCallback(() => setState((s) => resetStopwatch(s)), []);

  const lap = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => recordLap(s, timestamp));
  }, []);

  return {
    status: state.status,
    elapsedMs: getElapsedMs(state, now),
    /** Local-clock start of the current running segment (else null) — stable values live sharing syncs on. */
    startedAt: state.startedAt,
    accumulatedMs: state.accumulatedMs,
    laps: state.laps,
    start,
    pause,
    resume,
    reset,
    lap,
  };
}
