import {
  PROGRESS_RING_CENTER,
  PROGRESS_RING_CIRCUMFERENCE,
  PROGRESS_RING_MARKER_RADIUS,
  PROGRESS_RING_RADIUS,
  PROGRESS_RING_STROKE_WIDTH,
  progressRingDashOffset,
  progressRingTip,
} from "@/lib/timing/progress-ring";

type ProgressRingProps = {
  /** How much of the ring the coloured arc covers, 0–1, clockwise from 12 o'clock. */
  fraction: number;
  /** Draw the filled dot on the arc's moving end. */
  showMarker: boolean;
  /** Arc colour class; the marker uses the matching fill. Defaults to the timer colour. */
  tone?: "accent" | "muted";
  /** Pulse the arc and the marker together (a timer's last seconds). */
  pulse?: boolean;
  /**
   * Multiplies the stroke width and marker radius, for a ring that renders
   * larger than others next to the same-size digits (see
   * STOPWATCH_RING_LINE_SCALE), so the on-screen line and dot still match.
   */
  lineScale?: number;
};

const ARC_TONE = { accent: "stroke-accent", muted: "stroke-border" } as const;
const MARKER_TONE = { accent: "fill-accent", muted: "fill-border" } as const;

/**
 * The shared ring behind the Countdown, Pomodoro and Digital Stopwatch
 * digits: background track, coloured arc and the marker on its moving end.
 * Absolutely positioned to fill its (square) parent; decorative only, the
 * digits carry the accessible reading.
 *
 * The marker is placed from the same `fraction` as the arc's dash offset,
 * so it is always on the arc's tip. Neither the offset nor the marker is
 * animated: both follow the real elapsed/remaining time at the clock
 * store's tick rate, so a pause, resume or reset never lags or overshoots.
 * The `-rotate-90` on the SVG starts the arc at 12 o'clock.
 */
export function ProgressRing({ fraction, showMarker, tone = "accent", pulse = false, lineScale = 1 }: ProgressRingProps) {
  const tip = progressRingTip(fraction);
  const pulseClass = pulse ? "animate-pulse" : "";
  const strokeWidth = PROGRESS_RING_STROKE_WIDTH * lineScale;
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90">
      <circle
        cx={PROGRESS_RING_CENTER}
        cy={PROGRESS_RING_CENTER}
        r={PROGRESS_RING_RADIUS}
        fill="none"
        strokeWidth={strokeWidth}
        className="stroke-border transition-colors duration-150"
      />
      <circle
        data-progress-ring-arc=""
        cx={PROGRESS_RING_CENTER}
        cy={PROGRESS_RING_CENTER}
        r={PROGRESS_RING_RADIUS}
        fill="none"
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        className={`${ARC_TONE[tone]} transition-colors duration-150 ${pulseClass}`}
        strokeDasharray={PROGRESS_RING_CIRCUMFERENCE}
        strokeDashoffset={progressRingDashOffset(fraction)}
      />
      {showMarker && (
        <circle
          data-progress-ring-marker=""
          cx={tip.x}
          cy={tip.y}
          r={PROGRESS_RING_MARKER_RADIUS * lineScale}
          className={`${MARKER_TONE[tone]} transition-colors duration-150 ${pulseClass}`}
        />
      )}
    </svg>
  );
}
