"use client";

import { useEffect } from "react";
import type { PomodoroStatus } from "@/lib/timing/pomodoro";
import { isTypingTarget } from "@/lib/dom/is-typing-target";
import { isShortcutExemptTarget } from "@/lib/dom/is-shortcut-exempt-target";
import { blockLockedShortcut } from "@/lib/dom/block-locked-shortcut";

type PomodoroShortcutActions = {
  status: PomodoroStatus;
  start: () => void;
  pause: () => void;
  resume: () => void;
  beginNext: () => void;
  skip: () => void;
  /** "Lock controls" is on: no shortcut may change the timer. */
  locked?: boolean;
};

// Space triggers whatever the *visible primary action* currently is (Start /
// Pause / Resume / "Start the next phase" while awaiting-start) — kept
// coherent with the on-screen control, same principle as the countdown
// timer's shortcuts. S skips the current or awaiting phase. No shortcut for
// End Session, per the approved design; Space does nothing at "completed" —
// Restart/New session are deliberately two distinct, equally-weighted
// actions there, so neither gets a default keyboard bias.
export function usePomodoroShortcuts({
  status,
  start,
  pause,
  resume,
  beginNext,
  skip,
  locked = false,
}: PomodoroShortcutActions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;
      // e.g. the live-share panel: Space/Enter press its focused buttons instead.
      if (isShortcutExemptTarget(event.target)) return;
      if (blockLockedShortcut(event, locked)) return;

      if (event.code === "Space") {
        if (status === "configuring") {
          event.preventDefault();
          start();
        } else if (status === "running") {
          event.preventDefault();
          pause();
        } else if (status === "paused") {
          event.preventDefault();
          resume();
        } else if (status === "awaiting-start") {
          event.preventDefault();
          beginNext();
        }
        return;
      }

      if (event.key === "s" || event.key === "S") {
        if (status === "running" || status === "paused" || status === "awaiting-start") {
          skip();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [status, start, pause, resume, beginNext, skip, locked]);
}
