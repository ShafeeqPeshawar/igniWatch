"use client";

import type { StopwatchStatus } from "@/lib/timing/stopwatch";
import { useLiveShare } from "./use-live-share";

/**
 * Live sharing for the Stopwatch — the generic `useLiveShare` fed with
 * the stopwatch's timestamp anchor. Sent as "elapsed ms right now"; the
 * server pins a running stopwatch to its own clock (see
 * lib/live-share/live-stopwatch.ts). Laps are deliberately never part of
 * the input: they stay on this device.
 */
export type StopwatchSyncInput = {
  status: StopwatchStatus;
  /** Local-clock start of the current running segment; null unless running. */
  startedAt: number | null;
  /** Elapsed time from completed segments (the whole elapsed time when paused). */
  accumulatedMs: number;
};

function toStopwatchPayload(input: StopwatchSyncInput, now: number) {
  const elapsedMs =
    input.status === "running" && input.startedAt !== null
      ? input.accumulatedMs + Math.max(0, now - input.startedAt)
      : input.accumulatedMs;
  return { status: input.status, elapsedMs: input.status === "idle" ? 0 : Math.round(elapsedMs) };
}

/** Changes exactly on start/pause/resume/reset — both values are fixed while a segment runs. */
function stopwatchSyncKey(input: StopwatchSyncInput): string {
  return `${input.status}|${input.startedAt}|${input.accumulatedMs}`;
}

export function useLiveStopwatchShare(stopwatch: StopwatchSyncInput) {
  const input: StopwatchSyncInput = {
    status: stopwatch.status,
    startedAt: stopwatch.startedAt,
    accumulatedMs: stopwatch.accumulatedMs,
  };
  const share = useLiveShare(input, stopwatchSyncKey(input), {
    toPayload: toStopwatchPayload,
    timerType: "stopwatch",
    viewerPath: "stopwatch",
  });
  return { ...share, canShare: stopwatch.status === "running" || stopwatch.status === "paused" };
}
