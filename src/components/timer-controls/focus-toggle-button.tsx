"use client";

import { Maximize2, Minimize2 } from "lucide-react";

type FocusToggleButtonProps = {
  isFocusView: boolean;
  onToggle: () => void;
  /**
   * Optional accessible names, e.g. the Stopwatch's approved "Focus
   * workspace" / "Exit focus workspace". Each must start with the visible
   * text ("Focus" / "Exit Focus") so speech-input users can say what they
   * see. Without them the visible text is the accessible name.
   */
  enterLabel?: string;
  exitLabel?: string;
};

/**
 * The Focus / Exit Focus toggle in each timer's top-right toolbar. The label
 * is always visible text beside the arrow icon (not a tooltip), so it reads
 * on phones too; at 320px it still fits on one row beside the Lock and
 * Sound buttons. Same 40px height and border style as its neighbours.
 */
export function FocusToggleButton({ isFocusView, onToggle, enterLabel, exitLabel }: FocusToggleButtonProps) {
  const text = isFocusView ? "Exit Focus" : "Focus";
  const name = isFocusView ? exitLabel : enterLabel;

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={name}
      title={name ?? text}
      className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-md border border-border px-3 text-sm font-medium text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
    >
      {isFocusView ? (
        <Minimize2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
      )}
      {text}
    </button>
  );
}
