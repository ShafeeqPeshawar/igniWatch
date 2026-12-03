import {
  COUNTDOWN_RING_CENTER,
  countdownRemainingFraction,
  countdownRingTip,
  shouldShowCountdownRingMarker,
} from "@/lib/timing/countdown-ring";
import { formatCountdownTime, formatDurationForAnnouncement } from "@/lib/timing/format";

const PROGRESS_RADIUS = 92;
const PROGRESS_CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RADIUS;
// Widened from the original 1.25 (too thin to read clearly) to ~5 — still
// comfortably inside the circle's own radius (92 + half of 5 = 94.5, well
// under the 100-unit viewBox edge), so neither stroke clips. The existing
// background-track circle below already provided the "two concentric
// strokes" structure; at 1.25 units it simply wasn't thick enough for
// either ring to read clearly against the other.
const PROGRESS_STROKE_WIDTH = 5;
// The filled dot on the arc's moving end: a little wider than the stroke so
// it reads as a marker, small enough that the digits stay the focus.
// 92 + 6.5 = 98.5, still inside the 100-unit viewBox edge.
const PROGRESS_MARKER_RADIUS = 6.5;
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

  const remainingFraction = countdownRemainingFraction(remainingMs, durationMs);
  // At completion the ring shows as a deliberate full circle (a "done"
  // badge) rather than the fully-drained, nearly-invisible arc the plain
  // remaining-fraction math would otherwise produce — see
  // docs/UI-UX.md, "Completed state" for why this isn't the sole signal
  // of completion (the visible "Time's up" text and status announcement
  // both carry that independently).
  const dashOffset = isCompleted ? 0 : PROGRESS_CIRCUMFERENCE * (1 - remainingFraction);
  const isUrgent = !isCompleted && remainingMs > 0 && remainingMs <= URGENT_THRESHOLD_MS;
  // Same fraction as the arc, so the marker is always on its tip: it moves
  // only when the remaining time does (still while paused, back at 12
  // o'clock after a reset) and is hidden at zero so the ring reads as empty.
  const showMarker = shouldShowCountdownRingMarker(remainingMs, durationMs, isCompleted);
  const markerTip = countdownRingTip(remainingFraction, PROGRESS_RADIUS);

  const textSizeClasses =
    size === "focus"
      ? "text-display-md sm:text-display-lg lg:text-display-xl"
      : "text-display-sm sm:text-display-md";

  const paddingClasses = size === "focus" ? "p-7 sm:p-9 lg:p-12" : "p-5 sm:p-7";

  return (
    <div
      className={`relative mx-auto flex aspect-square w-fit max-w-full items-center justify-center rounded-full ${paddingClasses}`}
    >
      {/* Progress direction/behaviour is unchanged — this was already
          correct and is preserved exactly: `dashOffset` alone (computed
          above from the untouched `remainingFraction`) determines how
          much of the circle is visible, and the `-rotate-90` on the
          whole `<svg>` is what makes that visible arc start at 12
          o'clock and drain clockwise as time elapses. Only the stroke
          width and the two circles' colour-transition classes changed
          below — no animation was added to `strokeDashoffset` itself,
          deliberately: the value already updates smoothly at the shared
          clock store's real tick rate (see docs/PERFORMANCE.md, "Timer
          accuracy"), and a CSS/JS transition layered on top could lag or
          overshoot the true remaining time across a pause/resume/reset,
          which is exactly the "animation that creates inaccurate
          progress" this component must avoid. */}
      <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90">
        <circle
          cx={COUNTDOWN_RING_CENTER}
          cy={COUNTDOWN_RING_CENTER}
          r={PROGRESS_RADIUS}
          fill="none"
          strokeWidth={PROGRESS_STROKE_WIDTH}
          className="stroke-border transition-colors duration-150"
        />
        <circle
          cx={COUNTDOWN_RING_CENTER}
          cy={COUNTDOWN_RING_CENTER}
          r={PROGRESS_RADIUS}
          fill="none"
          strokeWidth={PROGRESS_STROKE_WIDTH}
          strokeLinecap="round"
          className={`stroke-accent transition-colors duration-150 ${isUrgent ? "animate-pulse" : ""}`}
          strokeDasharray={PROGRESS_CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
        {showMarker && (
          <circle
            data-countdown-ring-marker=""
            cx={markerTip.x}
            cy={markerTip.y}
            r={PROGRESS_MARKER_RADIUS}
            className={`fill-accent transition-colors duration-150 ${isUrgent ? "animate-pulse" : ""}`}
          />
        )}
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
