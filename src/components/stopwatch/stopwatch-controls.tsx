"use client";

import { Flag, Pause, Play, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { StopwatchStatus } from "@/lib/timing/stopwatch";
import { DIGITAL_WORKSPACE_CSS_VARIABLES } from "@/lib/workspace/digital-workspace-presentation";

type StopwatchControlsProps = {
  status: StopwatchStatus;
  size?: "default" | "focus";
  /**
   * Digital Focus Workspace only (Phase 6F3.4, narrowed in 6F3.5) — when
   * true, the gap above the capsule reads a CSS custom property
   * (`var(--digital-controls-gap, 32px)`, set on the ancestor
   * `WorkspaceWidget` root and updated live during a gesture) instead of
   * the fixed `mt-8` class. The capsule's own button dimensions are
   * deliberately **not** part of this — Phase 6F3.5 stopped continuously
   * scaling the controls at all (they always use the same fixed
   * `size`-based classes below, everywhere, including here) after human
   * performance testing traced a remaining Stopwatch-counter micro-
   * freeze during resize to the flex-layout renegotiation + text
   * remeasurement three continuously-resizing sibling buttons caused on
   * every pointermove; resizing a stopwatch is about reading the time
   * more easily, not about the buttons changing size, so removing that
   * scaling cost nothing in practice. See
   * `lib/workspace/digital-workspace-presentation.ts`.
   */
  cssGap?: boolean;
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
  cssGap = false,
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

  const wrapperMarginClass = cssGap ? "" : "mt-8";
  const wrapperStyle = cssGap ? { marginTop: `var(${DIGITAL_WORKSPACE_CSS_VARIABLES.controlsGap}, 32px)` } : undefined;

  return (
    <div
      className={`${wrapperMarginClass} inline-flex items-center gap-1 rounded-full border border-border bg-surface p-2 shadow-sm`}
      style={wrapperStyle}
    >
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
