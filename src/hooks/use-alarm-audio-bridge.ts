"use client";

import { useEffect } from "react";
import { createAlarmSession } from "@/lib/audio/alarm-session";
import type { ActiveOccurrence } from "@/lib/scheduling/ringing-coordinator";

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  );
}

/**
 * The ONE shared calendar-alarm `AudioContext`/`alarmSession` pair (Phase
 * 7C2.4) — deliberately module-level, not a `useRef`, mirroring the
 * already-established `cachedAlarms` pattern in `use-alarms.ts`. This is
 * what lets a genuine user gesture elsewhere in the tree (`AlarmFormDialog`'s
 * Save button, via `primeAlarmAudio` below) and the root-mounted ringing
 * runtime (via `getAlarmAudioSession` below, called from
 * `useAlarmAudioBridge`) share the exact same `AudioContext` instance
 * without React Context — the two are otherwise unrelated components
 * elsewhere in the component tree. Entirely separate from
 * `useCompletionSound`'s own per-component-instance context (used by
 * Countdown/Pomodoro, and by `AlarmFormDialog`'s own SoundMenu preview) —
 * this module is never imported by, and never touches, that hook.
 * Never constructed merely because a module imports this file or a
 * component renders — only ever constructed lazily, inside `primeAlarmAudio`
 * or `getAlarmAudioSession`, both called only from real event handlers/
 * effects. Survives ordinary in-app route navigation for free, since it is
 * not tied to any one component's lifecycle at all. No explicit teardown is
 * needed or added — page-lifetime singleton state, cleaned up implicitly
 * when the page itself unloads, exactly like `useCompletionSound`'s own
 * `audioContextRef` is never explicitly `.close()`'d either.
 */
let audioContext: AudioContext | null = null;
let alarmSession: ReturnType<typeof createAlarmSession> | null = null;

/**
 * Best-effort AudioContext construction/resume for the shared calendar-
 * alarm audio session. Called from `AlarmFormDialog`'s Save handler — a
 * real user gesture that necessarily precedes any enabled alarm definition
 * (and therefore any future ring) existing at all. Deliberately wraps the
 * ENTIRE body (construction included, not only `resume()`) in try/catch,
 * unlike `useCompletionSound.primeAudio`'s existing partial wrapping — this
 * function must be safe to call from a Save handler where a priming
 * failure must never prevent saving the alarm. Repeated calls are safe and
 * never accumulate contexts: the first call constructs the one shared
 * context; every later call only attempts to resume it if suspended.
 * Never played to prime — only construction/resume, no `playCompletionSound`
 * call. Never runs on the server (`typeof window === "undefined"` guard).
 */
export function primeAlarmAudio(): void {
  try {
    if (!audioContext) {
      const AudioContextClass = getAudioContextConstructor();
      if (!AudioContextClass) return;
      audioContext = new AudioContextClass();
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(() => {});
    }
  } catch {
    // Best-effort — a construction/resume failure must never escape to the caller.
  }
}

/**
 * The one shared calendar-alarm `alarmSession`, lazily created against
 * `audioContext` (itself possibly still `null`/unprimed at this point —
 * `alarm-session.ts` already handles a `null`/suspended context gracefully,
 * per its own `if (context) { ... }` guard, so lazy creation here never
 * needs to wait for priming to have already happened).
 */
export function getAlarmAudioSession() {
  if (!alarmSession) {
    alarmSession = createAlarmSession(() => audioContext);
  }
  return alarmSession;
}

/**
 * Best-effort resume of a possibly browser-re-suspended `AudioContext`
 * (Phase 7C2.5 hardening) — called by the bridge immediately before
 * starting an owner's audio session, since `primeAlarmAudio` only ever
 * runs once, at Save time, and a browser may autonomously re-suspend an
 * already-primed context after prolonged inactivity before an alarm
 * actually fires.
 *
 * Deliberately fire-and-forget: `context.resume()` returns a `Promise`,
 * but its settlement (success *or* rejection) is never awaited and has no
 * continuation that touches session/coordinator state — `.catch(() => {})`
 * only swallows a rejection so it can never become an unhandled promise
 * rejection. This is what makes the design race-free without a
 * cancellation/generation guard: since nothing observable ever happens
 * *after* `resume()` settles, there is no "stale completion" that could
 * start, restart, or otherwise interfere with any occurrence, no matter
 * when (or whether) the promise settles relative to a Dismiss/Dismiss
 * All/owner promotion. The caller (the bridge's effect) always calls
 * `session.start(...)` synchronously, in the same tick, regardless of this
 * function's outcome — Web Audio nodes scheduled against a still-suspended
 * context are not lost; the context's clock is frozen, not reset, while
 * suspended, so they still render correctly once/if the context resumes,
 * even moments later. This is why the alarm lifecycle never needs to wait
 * on — or be gated by — this call: no blocking, no retry, no polling, no
 * new context ever constructed here.
 */
export function attemptResumeIfSuspended(context: AudioContext | null): void {
  if (context && context.state === "suspended") {
    context.resume().catch(() => {});
  }
}

/**
 * The root audio bridge (Phase 7C2.4) — translates the ringing runtime's
 * `currentAudioOwnerKey` transitions into real calls against the shared
 * calendar-alarm `alarmSession`. Must be called from exactly one place
 * (`AlarmRuntimeHost`, alongside its one `useAlarmRuntime()` call) for the
 * same reason `useAlarmRuntime` itself must be — a second concurrent
 * instance would race the one shared session.
 *
 * The effect is keyed **only on the primitive `currentAudioOwnerKey`
 * string** — deliberately not on `activeDue` (whose array reference
 * changes on every reconciliation tick and every new occurrence joining,
 * even when the owner itself is untouched) and not on `now` — so a routine
 * 1Hz tick, or a new occurrence merely joining `activeDue` while another
 * one already owns audio, never restarts the current owner's session. See
 * docs/ARCHITECTURE.md, "Phase 7C2.4 — Audio Integration Architecture,"
 * for the full trace proving this ordering is safe even for "Once"'s
 * synchronous natural-completion callback (which can promote a new owner,
 * and therefore re-run this very effect, before this effect's own body has
 * returned its cleanup) — React's cleanup-before-next-effect-body ordering
 * guarantees the outgoing owner's session is always stopped before the
 * incoming owner's session starts, so `alarmSession.stop()` here always
 * belongs to whatever this same effect instance most recently started,
 * never a later one; no session generation/token is needed.
 */
export function useAlarmAudioBridge(
  activeDue: readonly ActiveOccurrence[],
  currentAudioOwnerKey: string | null,
  onAudioTurnFinished: (occurrenceKey: string) => void,
) {
  useEffect(() => {
    if (currentAudioOwnerKey === null) return;

    // Defensive lookups only — the coordinator's own invariants already
    // guarantee `currentAudioOwnerKey` names an active, non-Sound-Off
    // occurrence (see ringing-coordinator.ts's `promoteNextOwner`); these
    // checks exist purely so a hypothetical future inconsistency degrades
    // to "no audio starts" rather than throwing, starting arbitrary audio,
    // or retrying — never a coordinator-semantics change.
    const owner = activeDue.find((occurrence) => occurrence.occurrenceKey === currentAudioOwnerKey);
    if (!owner || owner.soundId === "none") return;

    // Phase 7C2.5 hardening — best-effort only; see attemptResumeIfSuspended's
    // own doc comment for why this never blocks/gates the start() below.
    attemptResumeIfSuspended(audioContext);

    const session = getAlarmAudioSession();
    session.start(owner.soundId, owner.ringDuration, () => onAudioTurnFinished(owner.occurrenceKey));

    return () => {
      session.stop();
    };
    // Deliberately keyed only on `currentAudioOwnerKey` — see the doc
    // comment above for why `activeDue`/`onAudioTurnFinished` must not be
    // in this dependency array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAudioOwnerKey]);
}
