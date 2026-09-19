"use client";

import { Pause, Play, RefreshCw, RotateCcw, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { CountdownStatus } from "@/lib/timing/countdown";

type CountdownControlsProps = {
  status: CountdownStatus;
  size?: "default" | "focus";
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onRestart: () => void;
};

type Action = { label: string; Icon: LucideIcon; onClick: () => void };

// The visible control set adapts to what's actually usable in each state,
// rather than always showing three slots with some permanently disabled —
// a control a user can never use right now is noise, not stability:
// - configuring / running: only the one action that matters (Start / Pause).
// - paused: both Restart and Reset, since both are genuinely valid there.
// - completed: exactly two unambiguous actions — run it again (Restart,
//   now the primary action) or set a new one ("Set new timer") — replacing
//   the earlier Restart + Start + Reset trio, where "Start" did nothing
//   (the engine only starts from configuring) and the set was ambiguous.
// The bordered "capsule" container only appears when there's more than one
// button to group (paused, completed) — with just the primary button
// (configuring, running), it stands alone rather than inside a visibly
// empty multi-button shell.
export function CountdownControls({
  status,
  size = "default",
  onStart,
  onPause,
  onResume,
  onReset,
  onRestart,
}: CountdownControlsProps) {
  const secondarySize = size === "focus" ? "h-16 px-7" : "h-14 px-6";
  const primarySize =
    size === "focus" ? "h-24 min-w-48 px-12 text-lg" : "h-20 min-w-40 px-10 text-base";

  let primary: Action;
  let secondaries: Action[];

  if (status === "running") {
    primary = { label: "Pause", Icon: Pause, onClick: onPause };
    secondaries = [];
  } else if (status === "paused") {
    primary = { label: "Resume", Icon: Play, onClick: onResume };
    secondaries = [
      { label: "Restart", Icon: RefreshCw, onClick: onRestart },
      { label: "Reset", Icon: RotateCcw, onClick: onReset },
    ];
  } else if (status === "completed") {
    primary = { label: "Restart", Icon: RefreshCw, onClick: onRestart };
    secondaries = [{ label: "Set new timer", Icon: RotateCcw, onClick: onReset }];
  } else {
    primary = { label: "Start", Icon: Play, onClick: onStart };
    secondaries = [];
  }

  // A lone secondary sits to the right of the primary button (matching
  // where Reset always sits when there are two), so the reading order is
  // always "primary action, then the alternative."
  const leftSecondary = secondaries.length === 2 ? secondaries[0] : null;
  const rightSecondary = secondaries.length === 2 ? secondaries[1] : (secondaries[0] ?? null);

  // The bordered/surfaced "capsule" chrome only appears when there's
  // actually more than one button inside it (paused, completed) — with
  // just the primary button (configuring, running), it stood alone inside
  // a visibly empty multi-button container, which read as broken.
  const wrapperClasses =
    secondaries.length > 0
      ? "mt-8 inline-flex items-center gap-1 rounded-full border border-border bg-surface p-2 shadow-sm"
      : "mt-8 inline-flex items-center";

  return (
    <div className={wrapperClasses}>
      {leftSecondary && (
        <Button
          variant="ghost"
          onClick={leftSecondary.onClick}
          className={`rounded-full hover:bg-background active:scale-95 ${secondarySize}`}
        >
          <leftSecondary.Icon className="h-4 w-4" aria-hidden="true" />
          {leftSecondary.label}
        </Button>
      )}

      <Button onClick={primary.onClick} className={`rounded-full active:scale-95 ${primarySize}`}>
        <primary.Icon className="h-5 w-5" aria-hidden="true" />
        {primary.label}
      </Button>

      {rightSecondary && (
        <Button
          variant="ghost"
          onClick={rightSecondary.onClick}
          className={`rounded-full hover:bg-background active:scale-95 ${secondarySize}`}
        >
          <rightSecondary.Icon className="h-4 w-4" aria-hidden="true" />
          {rightSecondary.label}
        </Button>
      )}
    </div>
  );
}
