"use client";

import { Maximize2, Minimize2 } from "lucide-react";
import { ButtonTooltip, TOOLTIP_TRIGGER_CLASS, useTooltipDismiss } from "@/components/ui/tooltip";

type FocusToggleButtonProps = {
  isFocusView: boolean;
  onToggle: () => void;
};

/**
 * The icon-only full-screen toggle in the Stopwatch, Countdown and Pomodoro
 * top-right toolbars. Behaviour is unchanged: `onToggle` is the shared
 * `useFocusView` toggle (real Fullscreen API where available, in-page
 * overlay fallback where not). Accessible name "Full screen" / "Exit full
 * screen", repeated by the shared toolbar tooltip (same one as Lock).
 */
export function FocusToggleButton({ isFocusView, onToggle }: FocusToggleButtonProps) {
  const tooltip = useTooltipDismiss();
  const label = isFocusView ? "Exit full screen" : "Full screen";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      {...tooltip.triggerProps}
      className={`${TOOLTIP_TRIGGER_CLASS} inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground`}
    >
      {isFocusView ? (
        <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-[18px] w-[18px]" aria-hidden="true" />
      )}
      <ButtonTooltip label={label} dismissed={tooltip.dismissed} />
    </button>
  );
}
