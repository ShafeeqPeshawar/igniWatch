"use client";

import { useState, type ReactNode } from "react";
import { Lock } from "lucide-react";
import { ButtonTooltip, TOOLTIP_TRIGGER_CLASS, useTooltipDismiss } from "@/components/ui/tooltip";

type ControlLockButtonProps = {
  /** Offer the button (timers show it only while running). */
  available: boolean;
  locked: boolean;
  onLock: () => void;
  onUnlock: () => void;
};

/**
 * The Lock controls / Unlock controls toggle, placed in each timer's
 * top-right toolbar beside the Focus button, so it stays visible in Focus
 * and fullscreen and never changes the approved control layouts.
 *
 * - Unlocked: a 40×40 icon button named "Lock controls".
 * - Locked: a filled pill with a visible "Unlock" label, named "Unlock
 *   controls" (the visible text is part of the accessible name).
 *
 * Tooltip: the shared toolbar `ButtonTooltip` (same look, placement, hover/
 * keyboard-focus behaviour and Escape dismissal as Full screen), not `title`.
 *
 * `data-keyboard-shortcuts="off"` lets Space/Enter press this button instead
 * of reaching the timer's own Space shortcut. The polite status region is
 * always mounted, so "Controls locked/unlocked" is announced reliably.
 */
export function ControlLockButton({ available, locked, onLock, onUnlock }: ControlLockButtonProps) {
  const [announcement, setAnnouncement] = useState("");
  const tooltip = useTooltipDismiss();
  const label = locked ? "Unlock controls" : "Lock controls";

  const toggle = () => {
    if (locked) {
      onUnlock();
      setAnnouncement("Controls unlocked");
    } else {
      onLock();
      setAnnouncement("Controls locked. Timer keeps running.");
    }
  };

  return (
    <div data-keyboard-shortcuts="off" className="contents">
      {(available || locked) && (
        <button
          type="button"
          onClick={toggle}
          aria-label={label}
          {...tooltip.triggerProps}
          className={`${TOOLTIP_TRIGGER_CLASS} ${
            locked
              ? "inline-flex h-10 items-center gap-1.5 rounded-md border border-transparent bg-accent-solid px-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-solid-hover"
              : "inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
          }`}
        >
          <Lock className="h-[18px] w-[18px]" aria-hidden="true" />
          {locked && "Unlock"}
          <ButtonTooltip label={label} dismissed={tooltip.dismissed} />
        </button>
      )}
      <span className="sr-only" role="status" aria-live="polite">
        {announcement}
      </span>
    </div>
  );
}

/**
 * Wraps a timer's controls. A disabled `<fieldset>` natively disables every
 * button inside it (visibly dimmed by their existing `disabled:` styles,
 * removed from the tab order, announced as unavailable) without changing
 * the controls components themselves. Unstyled block: no border, padding,
 * margin or min-width, so the layout is identical to the controls alone.
 */
export function LockableControls({ locked, children }: { locked: boolean; children: ReactNode }) {
  return (
    <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
      {children}
    </fieldset>
  );
}
