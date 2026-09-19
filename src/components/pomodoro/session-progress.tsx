import type { PomodoroPhase } from "@/lib/timing/pomodoro";

type SessionProgressProps = {
  phase: PomodoroPhase;
  focusPeriodsElapsed: number;
  focusSessionsTarget: number;
};

const PHASE_LABELS: Record<PomodoroPhase, string> = {
  focus: "Focus",
  "short-break": "Short Break",
  "long-break": "Long Break",
};

// Restrained, secondary supporting information — never a statistics panel.
// The phase name is the primary read here: its own line, bold, so it's
// immediately obvious at a glance without parsing a combined
// "SHORT BREAK · SESSION 1 OF 4" line. Session count and the dot row sit
// beneath it as clearly secondary detail. The dot row distinguishes
// filled / current / upcoming by shape and fill, not colour alone (a solid
// dot, an accent-outlined dot, and a plain muted-border dot), and carries
// one textual aria-label rather than being read dot-by-dot.
export function SessionProgress({ phase, focusPeriodsElapsed, focusSessionsTarget }: SessionProgressProps) {
  // While actively on a focus phase you're on the *next* slot past what's
  // elapsed; a break belongs to the session that just finished, not the
  // one about to start.
  const rawSessionNumber = phase === "focus" ? focusPeriodsElapsed + 1 : focusPeriodsElapsed;
  const sessionNumber = Math.min(Math.max(rawSessionNumber, 1), focusSessionsTarget);
  const summary = `${PHASE_LABELS[phase]} — Session ${sessionNumber} of ${focusSessionsTarget}`;

  return (
    <div className="mt-6 flex flex-col items-center gap-3">
      <p className="text-base font-semibold uppercase tracking-wide text-foreground sm:text-lg">
        {PHASE_LABELS[phase]}
      </p>
      <div className="flex flex-col items-center gap-2.5">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground-muted">
          Session {sessionNumber} of {focusSessionsTarget}
        </p>
        <div role="img" aria-label={summary} className="flex items-center gap-2">
          {Array.from({ length: focusSessionsTarget }, (_, index) => {
            const isFilled = index < focusPeriodsElapsed;
            const isCurrent = index === focusPeriodsElapsed;
            return (
              <span
                key={index}
                aria-hidden="true"
                className={`h-2.5 w-2.5 rounded-full ${
                  isFilled
                    ? "bg-accent"
                    : isCurrent
                      ? "border-2 border-accent bg-transparent"
                      : "border border-border bg-transparent"
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
