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
// see src/lib/timing/stopwatch.ts). At `sm:` (640px) and up, all three live
// inside one bordered capsule so they read as a single instrument cluster
// rather than three buttons floating independently near each other.
//
// **Mobile overflow fix.** Below `sm:`, that one-row capsule — three
// intrinsically-sized buttons with no `max-width`/wrapping — is wider than
// a 320px viewport's available content width (confirmed via investigation;
// 390px has just enough slack, 320px does not). Centered as a single unit,
// the excess overflows symmetrically: the primary button stays visually
// centered and visible, while Lap (left-most) and Reset (right-most) are
// each clipped by the opposite viewport edge — exactly the reported
// symptom. Below `sm:`, this now renders a separate, vertically-stacked
// arrangement instead: the primary button alone, centered, with Lap and
// Reset in their own centered row beneath it. This mirrors
// `CountdownControls`'/`PomodoroControls`' identical mobile-overflow fix,
// with one simplification those two files didn't have available: Lap and
// Reset are always real, visible, natively-`disabled`-when-inapplicable
// buttons with constant labels (never relabeled, unlike Countdown's right
// slot or Pomodoro's secondary slots) — so neither the `StackedLabel`
// stable-width trick nor an inert-placeholder slot is needed here; the
// exact same `secondarySize`/`disabled` logic already used by the desktop
// row is reused as-is in the mobile row, just rearranged.
//
// `hidden`/`flex sm:hidden` (two DOM blocks, not a CSS `order` toggle on
// one shared block) for the same reason as those two files: tab order
// follows DOM order, and `display: none` removes whichever block isn't
// currently showing from both the accessibility tree and the tab order
// entirely, so there's never a duplicate or mismatched focus stop at any
// width. `StopwatchControls` is shared by the default page and both the
// Digital and Analog Focus Workspaces (`size`/`cssGap` below) — the
// `sm:`/`hidden` split applies uniformly regardless of which caller is
// rendering, and the outer wrapper's margin (`wrapperMarginClass`/
// `wrapperStyle`, unchanged) is applied exactly once, above both blocks,
// so the Digital Workspace's live `cssGap` custom property keeps working
// identically to before this fix.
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

  // Shared by both arrangements below — status/label/icon/disabled logic
  // above is unaffected by which one is currently visible.
  const primaryButton = (
    <Button onClick={primary.onClick} className={`rounded-full active:scale-95 ${primarySize}`}>
      <primary.Icon className="h-5 w-5" aria-hidden="true" />
      {primary.label}
    </Button>
  );
  const lapButton = (
    <Button
      variant="ghost"
      onClick={onLap}
      disabled={!isRunning}
      className={`rounded-full hover:bg-background active:scale-95 ${secondarySize}`}
    >
      <Flag className="h-4 w-4" aria-hidden="true" />
      Lap
    </Button>
  );
  const resetButton = (
    <Button
      variant="ghost"
      onClick={onReset}
      disabled={!isPaused}
      className={`rounded-full hover:bg-background active:scale-95 ${secondarySize}`}
    >
      <RotateCcw className="h-4 w-4" aria-hidden="true" />
      Reset
    </Button>
  );

  return (
    <div className={wrapperMarginClass} style={wrapperStyle}>
      {/* Mobile (below `sm:`): primary button alone, centered; Lap/Reset in
          their own centered row beneath it. */}
      <div className="flex sm:hidden flex-col items-center gap-3">
        {primaryButton}
        <div className="flex items-center justify-center gap-2">
          {lapButton}
          {resetButton}
        </div>
      </div>

      {/* Desktop (`sm:` and up): the original one-row bordered capsule,
          unchanged. */}
      <div className="hidden sm:inline-flex sm:items-center gap-1 rounded-full border border-border bg-surface p-2 shadow-sm">
        {lapButton}
        {primaryButton}
        {resetButton}
      </div>
    </div>
  );
}
