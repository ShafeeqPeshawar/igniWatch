"use client";

import { useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";

type FocusToggleButtonProps = {
  isFocusView: boolean;
  onToggle: () => void;
};

/**
 * The icon-only full-screen toggle in the Stopwatch, Countdown and Pomodoro
 * top-right toolbars. Behaviour is unchanged: `onToggle` is the shared
 * `useFocusView` toggle (real Fullscreen API where available, in-page
 * overlay fallback where not).
 *
 * Accessible name "Full screen" / "Exit full screen". The tooltip is a small
 * CSS label, not `title`, because a native title never appears on keyboard
 * focus. It shows on hover (Tailwind's `hover` only applies to devices
 * that can hover, so a tap on a phone never leaves it stuck) and on
 * `:focus-visible` (keyboard, not a mouse click). Escape dismisses it
 * until the pointer leaves or focus moves (WCAG 1.4.13). It is aria-hidden
 * because it repeats the accessible name. Placed below the button and
 * right-aligned, since the button is the rightmost one near the top edge.
 */
export function FocusToggleButton({ isFocusView, onToggle }: FocusToggleButtonProps) {
  const [dismissed, setDismissed] = useState(false);
  const label = isFocusView ? "Exit full screen" : "Full screen";

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      onKeyDown={(event) => {
        if (event.key === "Escape") setDismissed(true);
      }}
      onBlur={() => setDismissed(false)}
      onPointerLeave={() => setDismissed(false)}
      className="group relative inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
    >
      {isFocusView ? (
        <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" />
      ) : (
        <Maximize2 className="h-[18px] w-[18px]" aria-hidden="true" />
      )}
      <span
        aria-hidden="true"
        data-focus-tooltip=""
        className={`pointer-events-none absolute right-0 top-full z-20 mt-2 whitespace-nowrap rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-foreground opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100 ${dismissed ? "invisible" : ""}`}
      >
        {label}
      </span>
    </button>
  );
}
