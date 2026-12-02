"use client";

import { useCallback, useState } from "react";
import { isControlLockActive, shouldReleaseControlLock } from "@/lib/timing/control-lock";

/**
 * "Lock controls" for a running timer. Plain component state: local to this
 * tab, never persisted (a reload starts unlocked), and it survives entering
 * or leaving Focus because the timer component stays mounted throughout.
 * Released during render (the same adjust-state-during-render pattern the
 * apps' announcement hooks use, not an effect) as soon as the timer stops
 * running, e.g. when a countdown or Pomodoro phase finishes.
 *
 * The lock only blocks the user's own controls and shortcuts. The timer
 * engine, completion sound and live sharing keep running untouched.
 */
export function useTimerControlLock(isRunning: boolean) {
  const [requested, setRequested] = useState(false);
  if (shouldReleaseControlLock(requested, isRunning)) setRequested(false);

  const lock = useCallback(() => {
    if (isRunning) setRequested(true);
  }, [isRunning]);
  const unlock = useCallback(() => setRequested(false), []);

  return { locked: isControlLockActive(requested, isRunning), lock, unlock };
}
