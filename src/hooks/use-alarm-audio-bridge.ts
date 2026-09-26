"use client";

import { useEffect, useSyncExternalStore } from "react";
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
 * Phase 7D.4 fix — a small, read-only "has a usable AudioContext been
 * constructed yet" signal, mirroring `use-active-occurrence-keys.ts`'s own
 * module-level `useSyncExternalStore` mirror pattern exactly.
 *
 * **Why this exists:** `primeAlarmAudio` (below) is the only place
 * `audioContext` is ever constructed, and its only call site is
 * `AlarmFormDialog`'s Save button — a gesture that necessarily precedes
 * any *newly created* alarm's first ring, but not an *already-persisted*
 * alarm's ring after a fresh page reload. A human-discovered defect: if a
 * page reloads while an unacknowledged occurrence is still within its
 * 5-minute grace window, the ringing runtime correctly reconstructs it and
 * assigns it `currentAudioOwnerKey` almost immediately — before any
 * priming gesture has occurred in this fresh page session — so
 * `useAlarmAudioBridge` calls `session.start()` against a `null` context,
 * and `alarm-session.ts`'s own `if (context) {...}` guard silently plays
 * nothing. This signal lets `useAlarmAudioBridge` react the moment a
 * usable context finally becomes available (via a later Save, or the new
 * `usePrimeAlarmAudioOnFirstGesture` page-wide listener below) and retry —
 * see that hook's own doc comment for exactly how the retry stays narrowly
 * scoped to "the still-current owner whose own attempt specifically failed
 * for lack of a context," never a blanket "restart on any readiness
 * change."
 *
 * **Strict transition semantics:** starts `false`; flips to `true` at most
 * once, only from inside `primeAlarmAudio`, only immediately after a
 * *successful* `new AudioContextClass()` construction — never on a
 * repeated call once already constructed, never on a construction failure
 * or an unsupported browser (both leave `audioContext` `null`, so the
 * `if (!audioContext)` guard is never entered again, so
 * `markAudioContextReady` is never called again). No persistence, no
 * timer, no polling — a plain in-memory flag notified via the same
 * `Set<listener>` shape every other module-level store in this codebase
 * already uses.
 */
let audioContextReady = false;
const audioContextReadyListeners = new Set<() => void>();

function markAudioContextReady(): void {
  if (audioContextReady) return;
  audioContextReady = true;
  audioContextReadyListeners.forEach((listener) => listener());
}

/** Exported alongside the store's other plain functions specifically so this module-level flag's own transition behavior is directly unit-testable, mirroring `use-active-occurrence-keys.ts`'s identical "test the plain exports" rationale. */
export function isAudioContextReady(): boolean {
  return audioContextReady;
}

/** Exported for the same reason `isAudioContextReady` is — directly unit-testable without rendering either React hook that otherwise consumes it via `useSyncExternalStore`. */
export function subscribeToAudioContextReady(listener: () => void): () => void {
  audioContextReadyListeners.add(listener);
  return () => audioContextReadyListeners.delete(listener);
}

/** A fixed `false` server/pre-hydration snapshot — deterministic and correct, since no `AudioContext` can exist before the client has ever run a gesture. */
function getAudioContextReadyServerSnapshot(): boolean {
  return false;
}

/**
 * Best-effort AudioContext construction/resume for the shared calendar-
 * alarm audio session. Called from `AlarmFormDialog`'s Save handler — a
 * real user gesture that necessarily precedes any enabled alarm definition
 * (and therefore any future ring) existing at all — and, as of Phase 7D.4,
 * also from `usePrimeAlarmAudioOnFirstGesture`'s page-wide listener below,
 * for the reload-within-grace case Save alone can't cover. Deliberately
 * wraps the ENTIRE body (construction included, not only `resume()`) in
 * try/catch, unlike `useCompletionSound.primeAudio`'s existing partial
 * wrapping — this function must be safe to call from a Save handler where
 * a priming failure must never prevent saving the alarm. Repeated calls
 * are safe and never accumulate contexts: the first call constructs the
 * one shared context (and marks it ready, exactly once); every later call
 * only attempts to resume it if suspended. Never played to prime — only
 * construction/resume, no `playCompletionSound` call. Never runs on the
 * server (`typeof window === "undefined"` guard).
 */
export function primeAlarmAudio(): void {
  try {
    if (!audioContext) {
      const AudioContextClass = getAudioContextConstructor();
      if (!AudioContextClass) return;
      audioContext = new AudioContextClass();
      markAudioContextReady();
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(() => {});
    }
  } catch {
    // Best-effort — a construction/resume failure must never escape to the
    // caller, and must never mark readiness: if `new AudioContextClass()`
    // itself is what threw, the `audioContext =` assignment never
    // completed, so `audioContext` stays whatever it was (null, on a first
    // attempt) — a later call will simply retry construction from scratch.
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
 * The effect is keyed on the primitive `currentAudioOwnerKey` string, plus
 * (Phase 7D.4 fix) `audioContextReady` — deliberately still **not** on
 * `activeDue` (whose array reference changes on every reconciliation tick
 * and every new occurrence joining, even when the owner itself is
 * untouched) and not on `now` — so a routine 1Hz tick, or a new occurrence
 * merely joining `activeDue` while another one already owns audio, never
 * restarts the current owner's session. See docs/ARCHITECTURE.md, "Phase
 * 7C2.4 — Audio Integration Architecture," for the full trace proving this
 * ordering is safe even for "Once"'s synchronous natural-completion
 * callback (which can promote a new owner, and therefore re-run this very
 * effect, before this effect's own body has returned its cleanup) —
 * React's cleanup-before-next-effect-body ordering guarantees the outgoing
 * owner's session is always stopped before the incoming owner's session
 * starts, so `alarmSession.stop()` here always belongs to whatever this
 * same effect instance most recently started, never a later one; no
 * session generation/token is needed.
 *
 * **Phase 7D.4 fix — narrowly-scoped reload-within-grace retry.** If
 * `audioContext` is still `null` when this effect runs (the reload bug:
 * an occurrence was reconstructed and promoted to owner before any priming
 * gesture happened this page session), it returns *without* calling
 * `session.start()` at all — there is nothing to start against yet, and no
 * cleanup is registered, since nothing was started. Adding
 * `audioContextReady` to the dependency array is what makes this
 * self-correcting: the moment a usable context becomes available (via a
 * later Save, or `usePrimeAlarmAudioOnFirstGesture` below), this effect
 * re-runs and re-evaluates **fresh, current** values of
 * `currentAudioOwnerKey`/`activeDue` — never a stale reference to whichever
 * occurrence originally hit the null-context branch. This is what
 * guarantees the tightened retry invariant by construction, with no extra
 * ref/flag needed: if the original owner was since Dismissed,
 * `currentAudioOwnerKey` is now `null` (or a different occurrence's key)
 * and the effect correctly does nothing for the old one; if ownership
 * moved to a different occurrence, that occurrence (not the stale one) is
 * what gets evaluated; and if a start already *succeeded* for the current
 * owner, `audioContextReady` can never transition a second time (it flips
 * `true` at most once, ever, for the whole page session — see its own doc
 * comment) — so no future readiness "change" exists to spuriously
 * re-trigger anything.
 */
export function useAlarmAudioBridge(
  activeDue: readonly ActiveOccurrence[],
  currentAudioOwnerKey: string | null,
  onAudioTurnFinished: (occurrenceKey: string) => void,
) {
  const audioContextReady = useSyncExternalStore(subscribeToAudioContextReady, isAudioContextReady, getAudioContextReadyServerSnapshot);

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

    // Phase 7D.4 fix — no context exists yet (the reload-within-grace
    // case). Nothing to start; nothing to clean up. This effect will
    // naturally re-run and retry once `audioContextReady` flips true — see
    // the doc comment above for why that retry is always scoped to
    // whichever occurrence is *actually* the current owner at that later
    // moment, never a stale one.
    if (!audioContext) return;

    const session = getAlarmAudioSession();
    session.start(owner.soundId, owner.ringDuration, () => onAudioTurnFinished(owner.occurrenceKey));

    return () => {
      session.stop();
    };
    // Deliberately keyed only on `currentAudioOwnerKey`/`audioContextReady`
    // — see the doc comment above for why `activeDue`/`onAudioTurnFinished`
    // must not be in this dependency array.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentAudioOwnerKey, audioContextReady]);
}

/**
 * Phase 7D.4 fix — the page-wide, one-time user-gesture priming listener
 * that closes the reload-within-grace gap `AlarmFormDialog`'s Save-only
 * priming left open. Mounted once from `AlarmRuntimeHost`, alongside
 * `useAlarmAudioBridge` — a second concurrent instance would attach
 * duplicate global listeners for no benefit, so it must not be mounted
 * elsewhere, for the same reason every other root-runtime hook in this
 * codebase must not be.
 *
 * **Listens for `pointerdown` and `keydown`** — `pointerdown` alone would
 * exclude keyboard-only users (a plain `Tab`/`Enter` flow never fires a
 * pointer event), so both are attached together; either one satisfies
 * browsers' own "was this triggered by a genuine user gesture" requirement
 * for constructing/resuming an `AudioContext`. Neither handler calls
 * `preventDefault`/`stopPropagation` — it only calls `primeAlarmAudio()`,
 * so ordinary page controls (links, buttons, form fields, the alarm list's
 * own Dismiss/Edit/Delete buttons) are completely unaffected; a click on
 * any of them both does its own normal thing *and* incidentally primes
 * audio, exactly as intended.
 *
 * **Self-removing, reactively.** The effect is keyed on `audioContextReady`
 * itself (read via the same `useSyncExternalStore` subscription
 * `useAlarmAudioBridge` uses): while not yet ready, it attaches both
 * listeners; the instant readiness flips `true` — whether because *this*
 * listener's own gesture just primed it, or because a Save click primed it
 * first, or any other path — React's effect-cleanup-before-next-run
 * ordering removes both listeners on the very next commit, and the new run
 * short-circuits (`if (ready) return`) without re-attaching anything. Since
 * `audioContextReady` can only ever transition once, this guarantees the
 * listeners are attached for at most one "not yet primed" window per page
 * session, never re-attached afterward, and never left dangling — the same
 * cleanup path also fires on true unmount.
 *
 * Never requests notification permission, never acknowledges or dismisses
 * an alarm, never touches coordinator/audio-ownership state directly —
 * this hook's only effect on the world is calling the existing, already-
 * safe `primeAlarmAudio()`.
 */
export function usePrimeAlarmAudioOnFirstGesture(): void {
  const ready = useSyncExternalStore(subscribeToAudioContextReady, isAudioContextReady, getAudioContextReadyServerSnapshot);

  useEffect(() => {
    if (ready) return;

    function handleGesture() {
      primeAlarmAudio();
    }

    window.addEventListener("pointerdown", handleGesture);
    window.addEventListener("keydown", handleGesture);
    return () => {
      window.removeEventListener("pointerdown", handleGesture);
      window.removeEventListener("keydown", handleGesture);
    };
  }, [ready]);
}
