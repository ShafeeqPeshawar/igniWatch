"use client";

import { Pause, Play, RefreshCw, RotateCcw, SkipForward, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PomodoroPhase, PomodoroStatus } from "@/lib/timing/pomodoro";

type PomodoroControlsProps = {
  status: PomodoroStatus;
  phase: PomodoroPhase;
  size?: "default" | "focus";
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onBeginNext: () => void;
  onSkip: () => void;
  onEnd: () => void;
  onRestart: () => void;
};

type Action = { label: string; Icon: LucideIcon; onClick: () => void };

const PHASE_WORD: Record<PomodoroPhase, string> = {
  focus: "Focus",
  "short-break": "Break",
  "long-break": "Long Break",
};

// Same adaptive-capsule principle as CountdownControls: only the controls
// that are actually usable right now are shown, and the bordered "capsule"
// chrome only appears once there's more than one button to group. Five
// states here instead of Countdown's four — awaiting-start is new, and its
// primary label names the *upcoming* phase explicitly ("Start Break"),
// never implying it's already running; the paired Skip stays plain since
// there's only one skip target on screen to disambiguate.
export function PomodoroControls({
  status,
  phase,
  size = "default",
  onStart,
  onPause,
  onResume,
  onBeginNext,
  onSkip,
  onEnd,
  onRestart,
}: PomodoroControlsProps) {
  const secondarySize = size === "focus" ? "h-16 px-7" : "h-14 px-6";
  const primarySize =
    size === "focus" ? "h-24 min-w-48 px-12 text-lg" : "h-20 min-w-40 px-10 text-base";

  let primary: Action;
  let secondaries: Action[];

  if (status === "running") {
    primary = { label: "Pause", Icon: Pause, onClick: onPause };
    secondaries = [{ label: "Skip", Icon: SkipForward, onClick: onSkip }];
  } else if (status === "paused") {
    primary = { label: "Resume", Icon: Play, onClick: onResume };
    secondaries = [
      { label: "Skip", Icon: SkipForward, onClick: onSkip },
      { label: "End session", Icon: RotateCcw, onClick: onEnd },
    ];
  } else if (status === "awaiting-start") {
    const phaseWord = PHASE_WORD[phase];
    primary = { label: `Start ${phaseWord}`, Icon: Play, onClick: onBeginNext };
    secondaries = [{ label: "Skip", Icon: SkipForward, onClick: onSkip }];
  } else if (status === "completed") {
    primary = { label: "Restart", Icon: RefreshCw, onClick: onRestart };
    secondaries = [{ label: "New session", Icon: RotateCcw, onClick: onEnd }];
  } else {
    primary = { label: "Start", Icon: Play, onClick: onStart };
    secondaries = [];
  }

  const leftSecondary = secondaries.length === 2 ? secondaries[0] : null;
  const rightSecondary = secondaries.length === 2 ? secondaries[1] : (secondaries[0] ?? null);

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
