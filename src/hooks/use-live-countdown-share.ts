"use client";

import type { CountdownStatus } from "@/lib/timing/countdown";
import type { LiveTimerType } from "@/lib/live-share/live-countdown";
import { useLiveShare } from "./use-live-share";

export type { LiveShareStatus, LiveShareStopState } from "./use-live-share";

/**
 * Live sharing for a countdown — the Countdown Timer, and (with
 * `timerType: "long-break"`) a Pomodoro long break. A thin wrapper around
 * the generic `useLiveShare`: a running countdown is sent as "remaining ms
 * right now" and the server pins it to an `endsAt` on its own clock.
 */
export type CountdownSyncInput = {
  status: CountdownStatus;
  durationMs: number;
  /** Local-clock deadline while running. */
  targetEndAt: number | null;
  /** Authoritative only when not running. */
  remainingMs: number;
  /** With status "completed": the owner ended it before its deadline. */
  endedEarly?: boolean;
};

function toCountdownPayload(input: CountdownSyncInput, now: number) {
  const durationMs = Math.round(input.durationMs);
  let remainingMs: number;
  if (input.status === "running" && input.targetEndAt !== null) {
    remainingMs = Math.max(0, Math.round(input.targetEndAt - now));
  } else if (input.status === "completed") {
    remainingMs = 0;
  } else {
    remainingMs = Math.round(input.remainingMs);
  }
  return {
    status: input.status,
    durationMs,
    remainingMs: Math.min(remainingMs, durationMs),
    endedEarly: input.status === "completed" && input.endedEarly === true,
  };
}

/**
 * Stable while running (only the deadline matters, and it doesn't change
 * frame to frame); otherwise the frozen remaining time — so a push happens
 * exactly on pause/resume/reset/restart/complete.
 */
function countdownSyncKey(input: CountdownSyncInput): string {
  const time = input.status === "running" ? `end:${input.targetEndAt}` : `rem:${input.remainingMs}`;
  return `${input.status}|${input.durationMs}|${time}|${input.endedEarly === true}`;
}

export function useLiveCountdownShare(
  countdown: CountdownSyncInput,
  { timerType = "countdown" }: { timerType?: LiveTimerType } = {},
) {
  return useLiveShare(countdown, countdownSyncKey(countdown), {
    toPayload: toCountdownPayload,
    timerType,
    viewerPath: "countdown",
  });
}
