/**
 * Maps the owner's Pomodoro state onto the shared long-break countdown.
 * Pure — no React, no clock reads.
 *
 * The shared timer is *only* the long break. While a long break is
 * running or paused it mirrors it exactly. The moment the Pomodoro is
 * anywhere else — the break finished, was skipped, the session was
 * ended/reset, or a new session started — the shared timer is "completed"
 * (the viewer's "Long break ended"), never the owner's next phase. The
 * server additionally treats a long-break share as terminal, so a later
 * long break in a new session can't revive an old link.
 */
import type { CountdownStatus } from "@/lib/timing/countdown";
import type { PomodoroPhase, PomodoroStatus } from "@/lib/timing/pomodoro";

export type LongBreakShareSource = {
  status: PomodoroStatus;
  phase: PomodoroPhase;
  longBreakMs: number;
  targetEndAt: number | null;
  remainingMs: number;
};

export type LongBreakShareInput = {
  status: CountdownStatus;
  durationMs: number;
  targetEndAt: number | null;
  remainingMs: number;
  endedEarly: boolean;
};

/** "Share live timer" is offered only while a long break is under way. */
export function isLongBreakShareable(status: PomodoroStatus, phase: PomodoroPhase): boolean {
  return phase === "long-break" && (status === "running" || status === "paused");
}

/**
 * `endedEarly` is supplied by the caller from the owner's own action
 * (Skip / End session during the long break) — a natural completion and a
 * skip leave the Pomodoro in the identical "completed" state, so it can't
 * be inferred from state alone.
 */
export function resolveLongBreakShareInput(source: LongBreakShareSource, endedEarly: boolean): LongBreakShareInput {
  if (source.phase === "long-break" && (source.status === "running" || source.status === "paused")) {
    return {
      status: source.status,
      durationMs: source.longBreakMs,
      targetEndAt: source.status === "running" ? source.targetEndAt : null,
      remainingMs: source.remainingMs,
      endedEarly: false,
    };
  }
  return { status: "completed", durationMs: source.longBreakMs, targetEndAt: null, remainingMs: 0, endedEarly };
}
