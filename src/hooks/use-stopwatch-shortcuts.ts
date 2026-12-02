"use client";

import { useEffect } from "react";
import type { StopwatchStatus } from "@/lib/timing/stopwatch";
import { isTypingTarget } from "@/lib/dom/is-typing-target";
import { isShortcutExemptTarget } from "@/lib/dom/is-shortcut-exempt-target";
import { blockLockedShortcut } from "@/lib/dom/block-locked-shortcut";

type StopwatchShortcutActions = {
  status: StopwatchStatus;
  start: () => void;
  pause: () => void;
  resume: () => void;
  lap: () => void;
  reset: () => void;
  /** "Lock controls" is on: no shortcut may change the timer or record a lap. */
  locked?: boolean;
};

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
  locked = false,
}: StopwatchShortcutActions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      // e.g. the live-share panel: Space/Enter press its focused buttons instead.
      if (isShortcutExemptTarget(event.target)) return;
      if (blockLockedShortcut(event, locked)) return;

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
  }, [status, start, pause, resume, lap, reset, locked]);
}
