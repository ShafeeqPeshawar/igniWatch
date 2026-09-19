import { formatCountdownTime, formatDurationForAnnouncement } from "@/lib/timing/format";

const PROGRESS_RADIUS = 92;
const PROGRESS_CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RADIUS;
const URGENT_THRESHOLD_MS = 10_000;

type CountdownDisplayProps = {
  remainingMs: number;
  durationMs: number;
  isCompleted?: boolean;
  size?: "default" | "focus";
};

// The hero element while a countdown is active. Reuses the stopwatch's
// aspect-square + width:fit-content ring geometry as-is (see
// src/components/stopwatch/stopwatch-display.tsx) — that technique solves
// "a ring around wide text, safely, at any size" generically, regardless of
// which tool it's for. What's deliberately different from the stopwatch:
// the ring here drains linearly from full to empty across the *whole*
// configured duration (a countdown has a real finish line), rather than
// repeating every 60 seconds like the stopwatch's chronograph sweep.
//
// Padding is intentionally *smaller* than the stopwatch's, not copied —
// "MM:SS" (5 chars) is meaningfully narrower than the stopwatch's
// "MM:SS.CC" (8 chars), so the same absolute padding used there produces a
// visibly larger gap here relative to the shorter text. These values were
// re-verified by hand at the narrowest case (no-hours format, smallest
// font tier) to keep a positive clearance margin; don't widen them back
// toward the stopwatch's without rechecking that math.
export function CountdownDisplay({
  remainingMs,
  durationMs,
  isCompleted = false,
  size = "default",
}: CountdownDisplayProps) {
  // Decided from the *configured* duration, not the current remaining
  // value — see formatCountdownTime's doc comment for why: it keeps the
  // digit count, and so the rendered width, constant for the whole run.
  const showHours = durationMs >= 3_600_000;

  const remainingFraction = durationMs > 0 ? remainingMs / durationMs : 0;
  // At completion the ring shows as a deliberate full circle (a "done"
  // badge) rather than the fully-drained, nearly-invisible arc the plain
  // remaining-fraction math would otherwise produce — see
  // docs/UI-UX.md, "Completed state" for why this isn't the sole signal
  // of completion (the visible "Time's up" text and status announcement
  // both carry that independently).
  const dashOffset = isCompleted ? 0 : PROGRESS_CIRCUMFERENCE * (1 - remainingFraction);
  const isUrgent = !isCompleted && remainingMs > 0 && remainingMs <= URGENT_THRESHOLD_MS;

  const textSizeClasses =
    size === "focus"
      ? "text-display-md sm:text-display-lg lg:text-display-xl"
      : "text-display-sm sm:text-display-md";

  const paddingClasses = size === "focus" ? "p-7 sm:p-9 lg:p-12" : "p-5 sm:p-7";

  return (
    <div
      className={`relative mx-auto flex aspect-square w-fit max-w-full items-center justify-center rounded-full ${paddingClasses}`}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="100" cy="100" r={PROGRESS_RADIUS} fill="none" strokeWidth="1.25" className="stroke-border" />
        <circle
          cx="100"
          cy="100"
          r={PROGRESS_RADIUS}
          fill="none"
          strokeWidth="1.25"
          strokeLinecap="round"
          className={`stroke-accent ${isUrgent ? "animate-pulse" : ""}`}
          strokeDasharray={PROGRESS_CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
      </svg>

      <p
        className={`relative whitespace-nowrap font-display tabular-nums text-foreground ${textSizeClasses}`}
        aria-label={formatDurationForAnnouncement(remainingMs)}
      >
        {formatCountdownTime(remainingMs, showHours)}
      </p>
    </div>
  );
}
