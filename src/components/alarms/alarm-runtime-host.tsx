"use client";

import { useAlarmRuntime } from "@/hooks/use-alarm-runtime";
import { AlarmRingingSurface } from "./alarm-ringing-surface";

/**
 * The single, app-wide mount point for the alarm ringing runtime (Phase
 * 7C2.2) and, as of Phase 7C2.3, the visible ringing surface built on top
 * of it — mounted once from the root layout so due-reconciliation and the
 * ringing experience continue across navigation between igniWatch routes,
 * not only while `/alarms` itself is open (an alarm must ring "while
 * igniWatch is open in this browser," not "while /alarms is open" — see
 * docs/ARCHITECTURE.md, "Phase 7C2 — Alarm Firing & Ringing Runtime").
 *
 * Calls `useAlarmRuntime()` exactly once and passes its return value down
 * to `AlarmRingingSurface` as a plain prop — deliberately not a second
 * `useAlarmRuntime()` call from the surface itself, and not React Context:
 * this parent/child prop-passing shape is all that's needed for the
 * surface's one consumer, and stays consistent with this codebase's
 * near-total avoidance of Context (see `useAlarms`'s own doc comment on
 * why module-level stores are preferred here) without introducing a
 * module-level store for coordinator state that nothing else needs yet.
 *
 * No audio until Phase 7C2.4.
 *
 * **Must never be mounted more than once.** `useAlarmRuntime` owns its
 * coordinator state via a plain `useState`, not a module-level store (see
 * that hook's own doc comment for why) — a second concurrent mount would
 * create a second, independent, unsynchronized copy of the active-occurrence
 * state, silently splitting due-reconciliation and Dismiss in two.
 */
export function AlarmRuntimeHost() {
  const runtime = useAlarmRuntime();
  return <AlarmRingingSurface runtime={runtime} />;
}
