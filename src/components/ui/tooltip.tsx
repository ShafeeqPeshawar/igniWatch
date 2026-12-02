"use client";

import { useState } from "react";

/**
 * Shared tooltip for the timers' top-right toolbar buttons (Full screen,
 * Lock controls). A small CSS label rather than `title`, because a native
 * title never appears on keyboard focus and can't be dismissed.
 *
 * Usage: put `TOOLTIP_TRIGGER_CLASS` on the button, spread
 * `useTooltipDismiss().triggerProps` onto it, and render `<ButtonTooltip>`
 * inside it.
 *
 * - Shows on hover (Tailwind's `hover` variants apply only on devices that
 *   can hover, so a tap on a phone never leaves it stuck) and on
 *   `:focus-visible` (keyboard focus, not a mouse click).
 * - Escape hides it until the pointer leaves or focus moves (WCAG 1.4.13).
 * - `aria-hidden`: the text repeats the button's accessible name.
 * - Below the button, right-aligned: these buttons sit at the top-right edge.
 *   Triggers have a 1px border (transparent if unstyled) and the tooltip is
 *   positioned from the padding box, so `-right-px` / `mt-[9px]` place it
 *   flush with the button's outer right edge, 8px below it.
 */
export const TOOLTIP_TRIGGER_CLASS = "group relative";

export function useTooltipDismiss() {
  const [dismissed, setDismissed] = useState(false);
  return {
    dismissed,
    triggerProps: {
      onKeyDown: (event: React.KeyboardEvent) => {
        if (event.key === "Escape") setDismissed(true);
      },
      onBlur: () => setDismissed(false),
      onPointerLeave: () => setDismissed(false),
    },
  };
}

export function ButtonTooltip({ label, dismissed }: { label: string; dismissed: boolean }) {
  return (
    <span
      aria-hidden="true"
      data-tooltip=""
      className={`pointer-events-none absolute -right-px top-full z-20 mt-[9px] whitespace-nowrap rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-foreground opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 ${dismissed ? "invisible" : ""}`}
    >
      {label}
    </span>
  );
}
