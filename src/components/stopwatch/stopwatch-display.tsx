import { formatDurationForAnnouncement, formatStopwatchTime } from "@/lib/timing/format";

const SWEEP_RADIUS = 92;
const SWEEP_CIRCUMFERENCE = 2 * Math.PI * SWEEP_RADIUS;

type StopwatchDisplayProps = {
  elapsedMs: number;
  size?: "default" | "focus";
};

// The hero element: large tabular-numeral digits, with a thin chronograph-
// style sweep ring behind them tracing the current position within the
// minute (0-60s) — a nod to a mechanical stopwatch's sub-dial, driven by
// the same real elapsed-time data as the digits rather than a decorative
// loop, so it stays meaningful under prefers-reduced-motion too.
//
// The ring box is sized as `aspect-square` + `width: fit-content` around
// the digits, with padding providing the gap to the ring. Because a square
// derives BOTH dimensions from the (wide, short) text's width, the result
// has generous vertical headroom by construction — the ring never has to be
// hand-tuned per breakpoint to avoid crossing the digits, and it can't
// silently start overlapping again if the text's rendered width changes
// (a locale/font change, an hours digit appearing). `width: fit-content`
// also inherently clamps to the available space in the container, so this
// never overflows its parent even at the largest text/padding combination.
export function StopwatchDisplay({ elapsedMs, size = "default" }: StopwatchDisplayProps) {
  const sweepFraction = (elapsedMs % 60_000) / 60_000;
  const dashOffset = SWEEP_CIRCUMFERENCE * (1 - sweepFraction);

  const textSizeClasses =
    size === "focus"
      ? "text-display-md sm:text-display-lg lg:text-display-xl"
      : "text-display-sm sm:text-display-md";

  // Padding is what tunes ring-to-digit spacing — keep it comfortable but
  // not excessive. These values were re-verified by hand against the
  // largest text/padding combination at each tier (worst case: the
  // "00:00.00" format, which is wider than any single-hour-digit format) to
  // confirm the ring still clears the digits with a positive margin; do not
  // reduce further without re-checking that math.
  const paddingClasses = size === "focus" ? "p-8 sm:p-10 lg:p-14" : "p-6 sm:p-8";

  return (
    <div
      className={`relative mx-auto flex aspect-square w-fit max-w-full items-center justify-center rounded-full ${paddingClasses}`}
    >
      <svg viewBox="0 0 200 200" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90">
        <circle cx="100" cy="100" r={SWEEP_RADIUS} fill="none" strokeWidth="1.25" className="stroke-border" />
        <circle
          cx="100"
          cy="100"
          r={SWEEP_RADIUS}
          fill="none"
          strokeWidth="1.25"
          strokeLinecap="round"
          className="stroke-accent"
          strokeDasharray={SWEEP_CIRCUMFERENCE}
          strokeDashoffset={dashOffset}
        />
      </svg>

      <p
        className={`relative whitespace-nowrap font-display tabular-nums text-foreground ${textSizeClasses}`}
        aria-label={formatDurationForAnnouncement(elapsedMs)}
      >
        {formatStopwatchTime(elapsedMs)}
      </p>
    </div>
  );
}
