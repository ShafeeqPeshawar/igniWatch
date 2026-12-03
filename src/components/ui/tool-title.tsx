import type { ReactNode } from "react";

/**
 * The visible page title of a tool page (Stopwatch, Countdown Timer,
 * World Clock, Pomodoro Timer): one shared style so the titles stay the
 * same size everywhere. 24px on phones and 28px from sm up, semibold, a
 * tight line height; uppercase in the accent colour, centred by the
 * tool's own centred column.
 */
export function ToolTitle({ children }: { children: ReactNode }) {
  return (
    <h1 className="text-center text-2xl/tight font-semibold uppercase tracking-wide text-accent sm:text-[28px]/tight">
      {children}
    </h1>
  );
}
