import { formatDurationForAnnouncement, formatStopwatchTime } from "@/lib/timing/format";
import { PrecisionAnalogStopwatch } from "@/components/analog/precision-analog-stopwatch";
import { MinimalAnalogStopwatch } from "@/components/analog/minimal-analog-stopwatch";
import { ClassicAnalogStopwatch } from "@/components/analog/classic-analog-stopwatch";
import type { StopwatchDisplayMode } from "@/hooks/use-stopwatch-display-mode";
import { DEFAULT_ANALOG_ACCENT, DEFAULT_ANALOG_FACE, type AnalogAccent, type AnalogFace } from "@/lib/analog/analog-preferences";
import { DIGITAL_WORKSPACE_CSS_VARIABLES } from "@/lib/workspace/digital-workspace-presentation";
import { ANALOG_WORKSPACE_CSS_VARIABLES } from "@/lib/workspace/analog-workspace-presentation";

const SWEEP_RADIUS = 92;
const SWEEP_CIRCUMFERENCE = 2 * Math.PI * SWEEP_RADIUS;

type StopwatchDisplayProps = {
  elapsedMs: number;
  mode?: StopwatchDisplayMode;
  face?: AnalogFace;
  accent?: AnalogAccent;
  size?: "default" | "focus";
  /** Analog Focus Workspace only (Phase 6F4) — see AnalogStopwatchDisplay below. */
  workspaceDialSize?: boolean;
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
  workspaceDialSize = false,
}: StopwatchDisplayProps) {
  if (mode === "analog") {
    return (
      <AnalogStopwatchDisplay
        elapsedMs={elapsedMs}
        face={face}
        accent={accent}
        size={size}
        workspaceDialSize={workspaceDialSize}
      />
    );
  }

  // Before the `size === "focus"` branch below: that one is the Digital
  // Focus *Workspace* renderer, which depends on CSS variables only the
  // workspace defines. Minimalist uses the plain centred focus view.
  if (mode === "minimalist") {
    return <MinimalistStopwatchDisplay elapsedMs={elapsedMs} size={size} />;
  }

  if (size === "focus") {
    return <DigitalFocusWorkspaceDisplay elapsedMs={elapsedMs} />;
  }

  const sweepFraction = (elapsedMs % 60_000) / 60_000;
  const dashOffset = SWEEP_CIRCUMFERENCE * (1 - sweepFraction);

  // Padding is what tunes ring-to-digit spacing — keep it comfortable but
  // not excessive. These values were re-verified by hand against the
  // largest text/padding combination (the "00:00.00" format, which is
  // wider than any single-hour-digit format) to confirm the ring still
  // clears the digits with a positive margin; do not reduce further
  // without re-checking that math.
  return (
    <div className="relative mx-auto flex aspect-square w-fit max-w-full items-center justify-center rounded-full p-6 sm:p-8">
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
        className="relative whitespace-nowrap font-display tabular-nums text-foreground text-display-sm sm:text-display-md"
        aria-label={formatDurationForAnnouncement(elapsedMs)}
      >
        {formatStopwatchTime(elapsedMs)}
      </p>
    </div>
  );
}

// The Minimalist face: the elapsed time alone, as large as the column
// allows — no sweep ring, no dial, no frame. `MM:SS` (or `H:MM:SS`) is the
// hero; the hundredths sit at half size in the muted colour, so the
// ever-changing digits don't compete with the reading itself. One element,
// one text node per part: its textContent is exactly
// formatStopwatchTime's output, and the aria-label is the same spoken
// duration every other face uses.
//
// Sizing is fluid (a viewport-relative clamp) rather than stepped per
// breakpoint, with the caps derived from the space available: the
// embedded column is max-w-xl minus padding (≈528px), and at the cap even
// an hours reading ("9:59:59.99", ≈5.1em wide in the mono display face)
// still fits. Arbitrary-value utility classes, not inline styles, so the
// production CSP (`style-src 'self'`) is unaffected.
const MINIMALIST_SIZE_CLASSES: Record<"default" | "focus", string> = {
  default: "text-[length:clamp(3rem,16vw,6.25rem)] py-8 sm:py-12",
  focus: "text-[length:clamp(3.5rem,18vw,12rem)] py-6",
};

function MinimalistStopwatchDisplay({ elapsedMs, size }: { elapsedMs: number; size: "default" | "focus" }) {
  const formatted = formatStopwatchTime(elapsedMs);
  const split = formatted.lastIndexOf(".");
  const main = formatted.slice(0, split);
  const hundredths = formatted.slice(split);
  return (
    <p
      className={`relative mx-auto max-w-full whitespace-nowrap text-center font-display leading-none tabular-nums text-foreground ${MINIMALIST_SIZE_CLASSES[size]}`}
      aria-label={formatDurationForAnnouncement(elapsedMs)}
    >
      {main}
      <span className="text-[0.5em] text-foreground-muted">{hundredths}</span>
    </p>
  );
}

// The Digital Focus Workspace's own hero rendering (Phase 6F3.1) —
// deliberately NOT the ring-backed presentation above. A user-resizable,
// user-positionable widget has no fixed viewport to anchor a chronograph
// ring's proportions against, and human review found the ring read as an
// accidental analog-clock outline once the widget could be freely moved
// and enlarged (see docs/ARCHITECTURE.md). Digits alone, breathing freely
// in the available space, is the correct composition here — the ring
// remains exactly as before everywhere else (the embedded default
// display above, and Analog Focus view's own dial, untouched).
//
// Sized by the workspace widget's own effective dimensions, not the
// `sm:`/`lg:` viewport-breakpoint escalation the embedded/focus-without-
// workspace displays use: resizing the widget must visibly, *smoothly*
// resize the instrument, which neither a viewport-driven size (the
// original design) nor a discrete tier system (Phase 6F3.2 — human
// testing found it visibly stepped while dragging) can do.
//
// The font size is a *static* reference to a CSS custom property
// (`var(--digital-digit-font-size, 80px)`), not a per-render numeric
// value (Phase 6F3.3 threaded a fresh px number through as a prop on
// every render; Phase 6F3.4 replaced that after human testing found
// live-resizing a running Stopwatch caused brief, periodic freezes of
// both the resize motion and the ticking counter — two independent
// React state updates, one ~60Hz from the timing engine and one from
// every `pointermove`, competing for the same main thread). The actual
// property is set on the ancestor `WorkspaceWidget` root — once per
// normal render, and imperatively via direct DOM writes during an
// active gesture (bypassing React entirely) — so this element's own
// `style` value never changes across renders, and the browser's own CSS
// cascade delivers live updates with no React re-render of this
// component required at all. This component is only ever reached when
// `mode !== "analog" && size === "focus"`, which — per `StopwatchApp` —
// only ever happens inside a Digital Focus Workspace, so the custom
// property is always in scope; the `, 80px` fallback is purely
// defensive. See `WorkspaceWidget` and
// `lib/workspace/digital-workspace-presentation.ts` for the full
// architecture.
function DigitalFocusWorkspaceDisplay({ elapsedMs }: { elapsedMs: number }) {
  return (
    <p
      className="relative mx-auto max-w-full whitespace-nowrap px-4 text-center font-display tabular-nums text-foreground"
      style={{ fontSize: `var(${DIGITAL_WORKSPACE_CSS_VARIABLES.digitFontSize}, 80px)` }}
      aria-label={formatDurationForAnnouncement(elapsedMs)}
    >
      {formatStopwatchTime(elapsedMs)}
    </p>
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
//
// `workspaceDialSize` (Phase 6F4) swaps the dial wrapper's fixed
// `ANALOG_DIAL_SIZE_CLASSES[size]` Tailwind width for a live, continuous
// `var(--analog-dial-size, ...)` inline size instead — the Analog
// counterpart of `DigitalFocusWorkspaceDisplay`'s font-size var below.
// Deliberately the *only* thing that responds continuously to the
// workspace: the eyebrow, this companion text, and the Stopwatch
// controls all stay exactly their existing fixed "focus" size, learning
// directly from Digital's own hard-won 6F3.5 lesson (scaling more than
// the one true "hero" element added live-layout cost for no product
// value) rather than repeating that discovery cycle for Analog. The SVG
// face itself (`viewBox="0 0 200 200"`, `h-full w-full`) needs no
// participation at all — it scales to whatever size this container is
// given, with zero tick/numeral/hand recalculation.
function AnalogStopwatchDisplay({
  elapsedMs,
  face,
  accent,
  size,
  workspaceDialSize = false,
}: {
  elapsedMs: number;
  face: AnalogFace;
  accent: AnalogAccent;
  size: "default" | "focus";
  workspaceDialSize?: boolean;
}) {
  const companionTextClasses = size === "focus" ? "text-2xl sm:text-3xl" : "text-xl sm:text-2xl";
  const dialClassName = workspaceDialSize ? "" : `aspect-square ${ANALOG_DIAL_SIZE_CLASSES[size]}`;
  const dialStyle = workspaceDialSize
    ? {
        width: `var(${ANALOG_WORKSPACE_CSS_VARIABLES.dialSize}, 440px)`,
        height: `var(${ANALOG_WORKSPACE_CSS_VARIABLES.dialSize}, 440px)`,
      }
    : undefined;

  return (
    <div className="flex flex-col items-center">
      {/* data-analog-accent scopes the Phase 6E5.2 --analog-accent CSS
          variable to exactly this wrapper — the smallest element
          containing the analog SVG instrument and nothing else (not the
          digital companion below it, not any control). See
          docs/ARCHITECTURE.md, Phase 6E5.3. */}
      <div className={dialClassName} style={dialStyle} data-analog-accent={accent}>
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
