import { ProgressRing } from "@/components/timer-ring/progress-ring";
import { formatCountdownTime, formatDurationForAnnouncement } from "@/lib/timing/format";
import { remainingProgressFraction, shouldShowRemainingMarker } from "@/lib/timing/progress-ring";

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
// The ring itself (track, arc, marker, sizes) is the shared ProgressRing.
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

  // At completion the ring shows as a deliberate full circle (a "done"
  // badge) rather than the fully-drained, nearly-invisible arc the plain
  // remaining-fraction math would otherwise produce — see
  // docs/UI-UX.md, "Completed state" for why this isn't the sole signal
  // of completion (the visible "Time's up" text and status announcement
  // both carry that independently).
  const fraction = isCompleted ? 1 : remainingProgressFraction(remainingMs, durationMs);
  const isUrgent = !isCompleted && remainingMs > 0 && remainingMs <= URGENT_THRESHOLD_MS;
  // The marker moves only when the remaining time does (still while
  // paused, back at 12 o'clock after a restart) and is hidden at zero.
  const showMarker = shouldShowRemainingMarker(remainingMs, durationMs, isCompleted);

  const textSizeClasses =
    size === "focus"
      ? "text-display-md sm:text-display-lg lg:text-display-xl"
      : "text-display-sm sm:text-display-md";

  const paddingClasses = size === "focus" ? "p-7 sm:p-9 lg:p-12" : "p-5 sm:p-7";

  return (
    <div
      className={`relative mx-auto flex aspect-square w-fit max-w-full items-center justify-center rounded-full ${paddingClasses}`}
    >
      <ProgressRing fraction={fraction} showMarker={showMarker} pulse={isUrgent} />

      <p
        className={`relative whitespace-nowrap font-display tabular-nums text-foreground ${textSizeClasses}`}
        aria-label={formatDurationForAnnouncement(remainingMs)}
      >
        {formatCountdownTime(remainingMs, showHours)}
      </p>
    </div>
  );
}
