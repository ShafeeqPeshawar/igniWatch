import { playCompletionSound, type CompletionSoundId } from "./completion-sounds";
import { recordPlay, shouldPlayAgain, startAlarm, stopAlarm, type AlarmState, type RingDurationId } from "./alarm-schedule";

const REPEAT_INTERVAL_MS = 1500;

/**
 * Drives repeated playback of a completion sound according to a ring
 * duration, using the pure decisions in alarm-schedule.ts. This is the one
 * place real `setTimeout` scheduling happens for alarm repetition.
 *
 * Guarantees, by construction:
 * - At most one pending timeout exists at any moment — `start()` always
 *   calls `stop()` first, so a second `start()` (e.g. a second completion)
 *   can never stack a second timer alongside the first.
 * - `stop()` is idempotent and safe to call from any state (idle, already
 *   stopped, mid-ring) — used both as an explicit user action and as the
 *   unconditional cleanup path.
 * - Each repetition is a fresh, independent call to playCompletionSound —
 *   never an unbroken/continuous oscillator — with a fixed gap between
 *   repetitions comfortably longer than any single sound (the longest is
 *   ~1.3s), so repetitions can't overlap each other.
 *
 * `getAudioContext` is a getter rather than a captured value because the
 * session is created before the AudioContext necessarily exists (it's
 * created lazily on first user gesture) — by the time `start()` is ever
 * actually called (only in response to a countdown completing, which can
 * only happen after Start was clicked), the context will be primed.
 *
 * **`onNaturalCompletion` (Phase 7C2.4, additive):** an optional third
 * `start()` argument, invoked exactly once when the ring duration finishes
 * on its own — never when explicitly `stop()`'d. Existing two-argument
 * callers (Countdown/Pomodoro's own `useCompletionSound.startAlarm`) are
 * completely unaffected: the parameter is optional and this file has no
 * other new behavior. The callback is plain per-session closure state
 * (alongside `soundId`/`timeoutId`/`state`) — `start()` always calls
 * `stop()` first, which clears it, so a stale callback from a previous
 * session can never survive into a new one; the exactly-once guarantee
 * inside `playAndScheduleNext` is made obvious by reading-then-clearing the
 * variable *before* invoking it (see below), not merely by trusting the
 * call site.
 */
export function createAlarmSession(getAudioContext: () => AudioContext | null) {
  let state: AlarmState = stopAlarm(startAlarm("once", 0));
  let soundId: CompletionSoundId = "none";
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  let onNaturalCompletion: (() => void) | null = null;

  function clearPendingTimeout() {
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  }

  function playAndScheduleNext() {
    const context = getAudioContext();
    if (context) {
      playCompletionSound(context, soundId);
    }

    state = recordPlay(state);
    const now = Date.now();

    if (shouldPlayAgain(state, now)) {
      timeoutId = setTimeout(playAndScheduleNext, REPEAT_INTERVAL_MS);
      return;
    }

    state = stopAlarm(state);
    // Capture-then-clear-then-invoke: the callback is consumed before it
    // runs, so even a callback that re-enters this session (e.g. the
    // ringing-runtime bridge calling `start()` again for the next
    // occurrence from inside this very callback) can never observe or
    // trigger a second invocation of this one.
    const completion = onNaturalCompletion;
    onNaturalCompletion = null;
    completion?.();
  }

  function start(nextSoundId: CompletionSoundId, ringDuration: RingDurationId, onComplete?: () => void) {
    stop();
    if (nextSoundId === "none") return;
    soundId = nextSoundId;
    onNaturalCompletion = onComplete ?? null;
    state = startAlarm(ringDuration, Date.now());
    playAndScheduleNext();
  }

  function stop() {
    clearPendingTimeout();
    state = stopAlarm(state);
    onNaturalCompletion = null;
  }

  function isRinging() {
    return state.status === "ringing";
  }

  return { start, stop, isRinging };
}
