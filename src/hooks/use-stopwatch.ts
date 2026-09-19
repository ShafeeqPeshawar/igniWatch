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

/**
 * A minimal external "clock" store shared by every mounted stopwatch: while
 * at least one subscriber is active it runs a requestAnimationFrame loop
 * (recomputing immediately on tab-visibility regain, since rAF is throttled
 * while hidden) and notifies subscribers each frame. `getSnapshot` returns
 * the timestamp captured at the last tick rather than calling `Date.now()`
 * itself, so repeated reads within one render pass stay consistent — a
 * requirement of `useSyncExternalStore`, and the reason this can't just be
 * `Date.now()` called directly during render (React treats that as an
 * impure render, since it can return a different value on every call).
 */
function createClockStore() {
  let now = Date.now();
  let frame: number | null = null;
  const listeners = new Set<() => void>();

  function notify() {
    now = Date.now();
    listeners.forEach((listener) => listener());
  }

  function loop() {
    notify();
    frame = requestAnimationFrame(loop);
  }

  function handleVisibilityChange() {
    if (document.visibilityState === "visible") notify();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (frame === null) {
        frame = requestAnimationFrame(loop);
        document.addEventListener("visibilitychange", handleVisibilityChange);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && frame !== null) {
          cancelAnimationFrame(frame);
          frame = null;
          document.removeEventListener("visibilitychange", handleVisibilityChange);
        }
      };
    },
    getSnapshot() {
      return now;
    },
  };
}

const clockStore = createClockStore();
const idleSubscribe = () => () => {};
const idleSnapshot = () => 0;
const serverSnapshot = () => 0;

export function useStopwatch() {
  const [state, setState] = useState<StopwatchState>(createStopwatchState);
  const isRunning = state.status === "running";

  // Only subscribes to the ticking clock while running — idle/paused reads
  // a static snapshot, since getElapsedMs ignores `now` in that case anyway.
  const now = useSyncExternalStore(
    isRunning ? clockStore.subscribe : idleSubscribe,
    isRunning ? clockStore.getSnapshot : idleSnapshot,
    serverSnapshot,
  );

  const start = useCallback(() => {
    const timestamp = Date.now();
    setState((s) => startStopwatch(s, timestamp));
  }, []);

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
    laps: state.laps,
    start,
    pause,
    resume,
    reset,
    lap,
  };
}
