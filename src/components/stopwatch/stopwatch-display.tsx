import { formatDurationForAnnouncement, formatStopwatchTime } from "@/lib/timing/format";
import { PrecisionAnalogStopwatch } from "@/components/analog/precision-analog-stopwatch";
import { MinimalAnalogStopwatch } from "@/components/analog/minimal-analog-stopwatch";
import { ClassicAnalogStopwatch } from "@/components/analog/classic-analog-stopwatch";
import type { StopwatchDisplayMode } from "@/hooks/use-stopwatch-display-mode";
import { DEFAULT_ANALOG_ACCENT, DEFAULT_ANALOG_FACE, type AnalogAccent, type AnalogFace } from "@/lib/analog/analog-preferences";

const SWEEP_RADIUS = 92;
const SWEEP_CIRCUMFERENCE = 2 * Math.PI * SWEEP_RADIUS;

type StopwatchDisplayProps = {
  elapsedMs: number;
  mode?: StopwatchDisplayMode;
  face?: AnalogFace;
  accent?: AnalogAccent;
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
export function StopwatchDisplay({
  elapsedMs,
  mode = "digital",
  face = DEFAULT_ANALOG_FACE,
  accent = DEFAULT_ANALOG_ACCENT,
  size = "default",
}: StopwatchDisplayProps) {
  if (mode === "analog") {
    return <AnalogStopwatchDisplay elapsedMs={elapsedMs} face={face} accent={accent} size={size} />;
  }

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

// Mobile (below `sm`) is deliberately unchanged from the first review —
// only the desktop (`sm`+) tier grew modestly, per the human-review
// request to make the dial "slightly more visually prominent on desktop"
// without touching the already-safe ~375px sizing.
const ANALOG_DIAL_SIZE_CLASSES: Record<"default" | "focus", string> = {
  default: "w-64 sm:w-80",
  focus: "w-80 sm:w-96 lg:w-[28rem]",
};

// The Precision face is the visual hero in Analog mode; the digital
// reading sits underneath as its precision companion — never the other
// way around, and never a disconnected card (docs/UI-UX.md). It reuses
// the exact same formatters as Digital mode's own hero text
// (formatStopwatchTime/formatDurationForAnnouncement) rather than a
// second implementation, and is the accessible source of truth for
// elapsed time here, since the dial itself is `aria-hidden`
// (docs/ACCESSIBILITY.md). The 30-minute subdial is cyclic by design —
// this companion is what makes ">30 minutes"/">60 minutes" unambiguous
// (see PrecisionAnalogStopwatch and docs/ARCHITECTURE.md).
//
// Deliberately `font-mono`, not `font-display` (Geist Mono), unlike every
// other digit display in the app: human review flagged the rendered
// companion as reading italic/handwritten even after a weight/tracking
// pass, so — per that direct instruction — this one element uses
// Tailwind's own default system-monospace stack instead (globals.css
// never overrides `--font-mono`, only `--font-sans`/`--font-display`, so
// this resolves to the browser's ui-monospace/SFMono-Regular/Menlo/
// Consolas stack with no new dependency and no change to Digital mode's
// hero digits or any other tool's typography).
function AnalogStopwatchDisplay({
  elapsedMs,
  face,
  accent,
  size,
}: {
  elapsedMs: number;
  face: AnalogFace;
  accent: AnalogAccent;
  size: "default" | "focus";
}) {
  const companionTextClasses = size === "focus" ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl";

  return (
    <div className="flex flex-col items-center">
      {/* data-analog-accent scopes the Phase 6E5.2 --analog-accent CSS
          variable to exactly this wrapper — the smallest element
          containing the analog SVG instrument and nothing else (not the
          digital companion below it, not any control). See
          docs/ARCHITECTURE.md, Phase 6E5.3. */}
      <div className={`aspect-square ${ANALOG_DIAL_SIZE_CLASSES[size]}`} data-analog-accent={accent}>
        {face === "minimal" ? (
          <MinimalAnalogStopwatch elapsedMs={elapsedMs} />
        ) : face === "classic" ? (
          <ClassicAnalogStopwatch elapsedMs={elapsedMs} />
        ) : (
          <PrecisionAnalogStopwatch elapsedMs={elapsedMs} />
        )}
      </div>
      <p
        className={`mt-4 whitespace-nowrap font-mono font-medium tabular-nums tracking-tight text-foreground ${companionTextClasses}`}
        aria-label={formatDurationForAnnouncement(elapsedMs)}
      >
        {formatStopwatchTime(elapsedMs)}
      </p>
    </div>
  );
}
