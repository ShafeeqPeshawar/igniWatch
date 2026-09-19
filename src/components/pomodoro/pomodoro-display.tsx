import { formatCountdownTime, formatDurationForAnnouncement } from "@/lib/timing/format";
import type { PomodoroPhase, PomodoroPlan } from "@/lib/timing/pomodoro";

const PROGRESS_RADIUS = 92;
const PROGRESS_CIRCUMFERENCE = 2 * Math.PI * PROGRESS_RADIUS;
const URGENT_THRESHOLD_MS = 10_000;

type PomodoroDisplayProps = {
  remainingMs: number;
  phase: PomodoroPhase;
  plan: PomodoroPlan;
  isAwaitingStart: boolean;
  isCompleted?: boolean;
  size?: "default" | "focus";
};

function phaseDurationMs(phase: PomodoroPhase, plan: PomodoroPlan): number {
  if (phase === "focus") return plan.focusMs;
  if (phase === "short-break") return plan.shortBreakMs;
  return plan.longBreakMs;
}

// Reuses the Countdown/Stopwatch aspect-square + width:fit-content ring
// geometry as-is — same technique, same padding tuning, since Pomodoro's
// "MM:SS" digits are the same width class as Countdown's. What's new: a
// distinct treatment while a phase is awaiting-start, so a loaded-but-not-
// running break or focus period never reads as already in progress — the
// ring uses the neutral border colour instead of the accent and stays
// static/full. The digits themselves stay at full contrast (unlike an
// earlier muted-digits treatment, which read as too disabled-looking
// alongside the muted ring) since the ring colour and the surrounding
// "Focus complete" / "Start Break" copy already communicate "not running"
// without needing a second, lower-contrast cue on the numbers.
export function PomodoroDisplay({
  remainingMs,
  phase,
  plan,
  isAwaitingStart,
  isCompleted = false,
  size = "default",
}: PomodoroDisplayProps) {
  const showHours = phaseDurationMs(phase, plan) >= 3_600_000;

  const durationMs = phaseDurationMs(phase, plan);
  const remainingFraction = durationMs > 0 ? remainingMs / durationMs : 0;
  // At completion `phase` still holds whatever the final long-break was —
  // its natural remaining-fraction math would compute 0/duration and drain
  // the ring to nothing, the exact bug already fixed once for Countdown's
  // completed state (see docs/UI-UX.md). Same fix, reused: show a
  // deliberate full ring instead.
  const dashOffset = isCompleted ? 0 : PROGRESS_CIRCUMFERENCE * (1 - remainingFraction);
  const isUrgent = !isAwaitingStart && !isCompleted && remainingMs > 0 && remainingMs <= URGENT_THRESHOLD_MS;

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
          className={`${isAwaitingStart ? "stroke-border" : "stroke-accent"} ${isUrgent ? "animate-pulse" : ""}`}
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
