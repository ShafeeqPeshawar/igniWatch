"use client";

import { useEffect } from "react";
import type { CountdownStatus } from "@/lib/timing/countdown";

type CountdownShortcutActions = {
  status: CountdownStatus;
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  restart: () => void;
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

// Space triggers whatever the *visible primary button* currently does
// (Start / Pause / Resume / Restart once completed — see
// CountdownControls), and R triggers the reset-like secondary action when
// one is available (paused: Reset; completed: "Set new timer") — kept
// coherent with the on-screen control set rather than a fixed, separate
// mapping. Disabled while typing in the duration inputs or a modifier key
// is held, same as the stopwatch's shortcuts.
export function useCountdownShortcuts({ status, start, pause, resume, reset, restart }: CountdownShortcutActions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isTypingTarget(event.target)) return;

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
  }, [status, start, pause, resume, reset, restart]);
}
