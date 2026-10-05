"use client";

import { useAlarmRuntime } from "@/hooks/use-alarm-runtime";
import { useAlarmAudioBridge, usePrimeAlarmAudioOnFirstGesture } from "@/hooks/use-alarm-audio-bridge";
import { useAlarmNotificationBridge } from "@/hooks/use-alarm-notification-bridge";
import { useAlarmAmbientInterruptionBridge } from "@/hooks/use-alarm-ambient-interruption-bridge";
import { AlarmRingingSurface } from "./alarm-ringing-surface";

/**
 * The single, app-wide mount point for the alarm ringing runtime (Phase
 * 7C2.2), the visible ringing surface (Phase 7C2.3), and, as of Phase
 * 7C2.4, the audio bridge — mounted once from the root layout so due-
 * reconciliation and the ringing experience continue across navigation
 * between igniWatch routes, not only while `/alarms` itself is open (an
 * alarm must ring "while igniWatch is open in this browser," not "while
 * /alarms is open" — see docs/ARCHITECTURE.md, "Phase 7C2 — Alarm Firing &
 * Ringing Runtime").
 *
 * Calls `useAlarmRuntime()` exactly once and passes its return value down
 * to `AlarmRingingSurface` as a plain prop — deliberately not a second
 * `useAlarmRuntime()` call from the surface itself, and not React Context:
 * this parent/child prop-passing shape is all that's needed for the
 * surface's one consumer, and stays consistent with this codebase's
 * near-total avoidance of Context (see `useAlarms`'s own doc comment on
 * why module-level stores are preferred here) without introducing a
 * module-level store for coordinator state that nothing else needs yet.
 * `useAlarmAudioBridge` is called from here too, alongside `useAlarmRuntime`
 * — one bridge instance, reacting only to `currentAudioOwnerKey` (see that
 * hook's own doc comment for the full ordering proof). `usePrimeAlarmAudioOnFirstGesture`
 * (Phase 7D.4 fix) is mounted alongside it — the page-wide, one-time
 * gesture listener that closes the reload-within-grace audio gap
 * `AlarmFormDialog`'s Save-only priming left open (see that hook's own doc
 * comment). `useAlarmNotificationBridge`
 * (Phase 7D.3b) is a third, independent bridge instance, consuming only
 * `activeDue`/`hourFormat`/`localTimeZone` from the same single runtime —
 * never `currentAudioOwnerKey` or anything audio-related, by design (see
 * that hook's own doc comment). `useAlarmAmbientInterruptionBridge`
 * (Phase 8D) is a fourth, independent bridge instance, consuming only
 * `activeDue` — it holds no state of its own, only decides when to call
 * Ambient's own already-existing `beginInterruption`/`endInterruption`
 * (see that hook's own doc comment for the full Alarm-kind-only,
 * edge-triggered contract).
 *
 * **Must never be mounted more than once.** `useAlarmRuntime` owns its
 * coordinator state via a plain `useState`, not a module-level store (see
 * that hook's own doc comment for why) — a second concurrent mount would
 * create a second, independent, unsynchronized copy of the active-occurrence
 * state, silently splitting due-reconciliation and Dismiss in two; a second
 * `useAlarmAudioBridge` instance would similarly race the one shared audio
 * session.
 */
export function AlarmRuntimeHost() {
  const runtime = useAlarmRuntime();
  useAlarmAudioBridge(runtime.activeDue, runtime.currentAudioOwnerKey, runtime.handleAudioTurnFinished);
  usePrimeAlarmAudioOnFirstGesture();
  useAlarmNotificationBridge(runtime.activeDue, runtime.hourFormat, runtime.localTimeZone);
  useAlarmAmbientInterruptionBridge(runtime.activeDue);
  return <AlarmRingingSurface runtime={runtime} />;
}
