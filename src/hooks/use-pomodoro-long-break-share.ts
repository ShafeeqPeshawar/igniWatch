"use client";

import { useCallback, useState } from "react";
import { useLiveCountdownShare } from "@/hooks/use-live-countdown-share";
import { isLongBreakShareable, resolveLongBreakShareInput } from "@/lib/live-share/pomodoro-long-break";
import type { PomodoroPhase, PomodoroStatus } from "@/lib/timing/pomodoro";

type PomodoroForSharing = {
  status: PomodoroStatus;
  phase: PomodoroPhase;
  plan: { longBreakMs: number };
  targetEndAt: number | null;
  remainingMs: number;
};

/**
 * Live sharing for a Pomodoro long break — the Countdown sharing hook
 * (same API, store, rate limit, viewer) fed by
 * `resolveLongBreakShareInput`, with `timerType: "long-break"`.
 *
 * `noteEarlyEnd()` must be called by the owner's own early-exit actions
 * (Skip, End session) *before* they run: a skipped long break and a
 * naturally finished one leave the Pomodoro in the same state, so this is
 * the only truthful source of "ended early". It's a no-op outside an
 * active long break.
 */
export function usePomodoroLongBreakShare(pomodoro: PomodoroForSharing) {
  const shareable = isLongBreakShareable(pomodoro.status, pomodoro.phase);
  const [endedEarly, setEndedEarly] = useState(false);

  // Adjusted during render (this codebase's standard pattern, not an
  // effect): a newly started long break begins un-ended.
  const [wasShareable, setWasShareable] = useState(shareable);
  if (shareable !== wasShareable) {
    setWasShareable(shareable);
    if (shareable) setEndedEarly(false);
  }

  const input = resolveLongBreakShareInput(
    {
      status: pomodoro.status,
      phase: pomodoro.phase,
      longBreakMs: pomodoro.plan.longBreakMs,
      targetEndAt: pomodoro.targetEndAt,
      remainingMs: pomodoro.remainingMs,
    },
    endedEarly,
  );
  const share = useLiveCountdownShare(input, { timerType: "long-break" });

  const noteEarlyEnd = useCallback(() => {
    if (shareable) setEndedEarly(true);
  }, [shareable]);

  return { ...share, canShare: shareable, noteEarlyEnd };
}
