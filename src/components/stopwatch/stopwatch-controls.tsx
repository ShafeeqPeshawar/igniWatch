"use client";

import { Flag, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StopwatchStatus } from "@/lib/timing/stopwatch";

type StopwatchControlsProps = {
  status: StopwatchStatus;
  size?: "default" | "focus";
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onLap: () => void;
  onReset: () => void;
};

// Primary (Start/Pause/Resume) is the one large, unmistakable action.
// Lap and Reset are secondary and only ever enabled when they're valid —
// Reset specifically stays disabled while running, so an in-progress run
// can never be discarded by accident (enforced again in the engine itself,
// see src/lib/timing/stopwatch.ts). All three live inside one bordered
// capsule so they read as a single instrument cluster rather than three
// buttons floating independently near each other.
export function StopwatchControls({
  status,
  size = "default",
  onStart,
  onPause,
  onResume,
  onLap,
  onReset,
}: StopwatchControlsProps) {
  const isRunning = status === "running";
  const isPaused = status === "paused";

  const primary = isRunning
    ? { label: "Pause", Icon: Pause, onClick: onPause }
    : isPaused
      ? { label: "Resume", Icon: Play, onClick: onResume }
      : { label: "Start", Icon: Play, onClick: onStart };

  const secondarySize = size === "focus" ? "h-16 px-7" : "h-14 px-6";
  const primarySize =
    size === "focus" ? "h-24 min-w-48 px-12 text-lg" : "h-20 min-w-40 px-10 text-base";

  return (
    <div className="mt-8 inline-flex items-center gap-1 rounded-full border border-border bg-surface p-2 shadow-sm">
      <Button
        variant="ghost"
        onClick={onLap}
        disabled={!isRunning}
        className={`rounded-full hover:bg-background active:scale-95 ${secondarySize}`}
      >
        <Flag className="h-4 w-4" aria-hidden="true" />
        Lap
      </Button>

      <Button onClick={primary.onClick} className={`rounded-full active:scale-95 ${primarySize}`}>
        <primary.Icon className="h-5 w-5" aria-hidden="true" />
        {primary.label}
      </Button>

      <Button
        variant="ghost"
        onClick={onReset}
        disabled={!isPaused}
        className={`rounded-full hover:bg-background active:scale-95 ${secondarySize}`}
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        Reset
      </Button>
    </div>
  );
}
