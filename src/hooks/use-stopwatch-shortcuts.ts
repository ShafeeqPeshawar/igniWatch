"use client";

import { useEffect } from "react";
import type { StopwatchStatus } from "@/lib/timing/stopwatch";

type StopwatchShortcutActions = {
  status: StopwatchStatus;
  start: () => void;
  pause: () => void;
  resume: () => void;
  lap: () => void;
  reset: () => void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

// Space start/pause/resume, L records a lap, R resets — all disabled while
// the user is typing anywhere else on the page, and while a modifier key is
// held (so browser/OS shortcuts using the same letters are left alone).
export function useStopwatchShortcuts({
  status,
  start,
  pause,
  resume,
  lap,
  reset,
}: StopwatchShortcutActions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (status === "idle") start();
        else if (status === "running") pause();
        else resume();
        return;
      }

      if (event.key === "l" || event.key === "L") {
        if (status === "running") lap();
        return;
      }

      if (event.key === "r" || event.key === "R") {
        if (status === "paused") reset();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [status, start, pause, resume, lap, reset]);
}
