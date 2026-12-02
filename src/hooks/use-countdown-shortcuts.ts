"use client";

import { useEffect } from "react";
import type { CountdownStatus } from "@/lib/timing/countdown";
import { isTypingTarget } from "@/lib/dom/is-typing-target";
import { isShortcutExemptTarget } from "@/lib/dom/is-shortcut-exempt-target";
import { blockLockedShortcut } from "@/lib/dom/block-locked-shortcut";

type CountdownShortcutActions = {
  status: CountdownStatus;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  restart: () => void;
  /** "Lock controls" is on: no shortcut may change the timer. */
  locked?: boolean;
};

// Space triggers whatever the *visible primary button* currently does
// (Start / Pause / Resume / Restart once completed — see
// CountdownControls), and R triggers the reset-like secondary action when
// one is available (paused: Reset; completed: "Set new timer") — kept
// coherent with the on-screen control set rather than a fixed, separate
// mapping. Disabled while typing in the duration inputs or a modifier key
// is held, same as the stopwatch's shortcuts.
export function useCountdownShortcuts({
  status,
  start,
  pause,
  resume,
  reset,
  restart,
  locked = false,
}: CountdownShortcutActions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      // e.g. the live-share panel: Space/Enter press its focused buttons instead.
      if (isShortcutExemptTarget(event.target)) return;
      if (blockLockedShortcut(event, locked)) return;

      if (event.code === "Space") {
        event.preventDefault();
        if (status === "configuring") start();
        else if (status === "running") pause();
        else if (status === "paused") resume();
        else if (status === "completed") restart();
        return;
      }

      if (event.key === "r" || event.key === "R") {
        if (status === "paused" || status === "completed") reset();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [status, start, pause, resume, reset, restart, locked]);
}
