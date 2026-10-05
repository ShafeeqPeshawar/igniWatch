"use client";

import { useEffect } from "react";
import { beginInterruption, endInterruption } from "./use-ambient-sound";
import type { ActiveOccurrence } from "@/lib/scheduling/ringing-coordinator";

/**
 * Phase 8D — the single integration point between the Alarm ringing
 * runtime and the Ambient Sounds runtime, implementing the Phase 8
 * product decision frozen since before Phase 8A began: "Ambient pauses
 * the instant an Alarm begins ringing, Alarm remains fully authoritative
 * throughout, and Ambient automatically resumes on Dismiss only if it
 * was playing immediately before the interruption."
 *
 * **Why this lives here, not in Ambient:** Ambient's own `beginInterruption`/
 * `endInterruption` (Phase 8A, unwired until now) already implement the
 * *effect* of an interruption on Ambient's own state — this hook's only
 * job is deciding *when* to call them, from data only the Alarm runtime
 * has. Mirroring `useAlarmAudioBridge`/`useAlarmNotificationBridge`'s own
 * shape exactly (a focused bridge consuming `activeDue` directly, mounted
 * from `AlarmRuntimeHost` alongside them) — not a new Ambient runtime,
 * not a second Alarm runtime, not a module-level store of its own: this
 * hook holds no state at all, just one effect.
 *
 * **Alarm-kind only, never Reminder** (Phase 8 decision 4: Reminder's own
 * due sound may play *over* Ambient, never pause/stop it — Reminder
 * coexistence is Phase 8E's concern, not this one's). `activeDue` carries
 * `kind` on every occurrence; this hook filters on it directly rather
 * than reusing `use-active-occurrence-keys.ts`'s existing projection,
 * which deliberately discards `kind` and would wrongly treat a
 * Reminder-only `activeDue` as alarm-worthy.
 *
 * **Edge-triggered, not render-triggered.** `hasActiveAlarm` is a plain
 * boolean recomputed every render, but the effect's dependency array is
 * that same boolean — React's `Object.is` comparison means the effect
 * only re-runs when the boolean's *value* actually flips, never merely
 * because `activeDue`'s array reference changed (a Reminder occurrence
 * being added/removed, or a second Alarm joining/leaving while at least
 * one Alarm remains active, both leave `hasActiveAlarm` unchanged). This
 * is what makes "the last active Alarm-kind occurrence, not any single
 * occurrence" the resume condition for free, with no manual ref-based
 * edge detection and no polling: Alarm A ringing then Alarm B also
 * ringing never re-triggers `beginInterruption` a second time (the
 * boolean stays `true`), and dismissing A while B remains active never
 * triggers `endInterruption` (the boolean stays `true` until B is the
 * last one gone). A Sound-Off Alarm still counts — `kind` is read, not
 * any audio-related field — so it still interrupts Ambient exactly like
 * an audible one, per the frozen trigger being "begins ringing," not
 * "Alarm audio begins playing."
 *
 * The kind-filtering decision itself is pulled out as `hasActiveAlarmOccurrence`
 * so it's directly unit-testable without rendering anything — this
 * codebase has no component-testing dependency, so the `useEffect`'s own
 * dependency-array edge-triggering (a React runtime guarantee, not
 * custom logic) is not independently exercised here, exactly mirroring
 * `use-alarm-audio-bridge.ts`'s own "the React hook itself is not
 * rendered/tested, only its plain logic is" precedent.
 */
export function hasActiveAlarmOccurrence(activeDue: readonly ActiveOccurrence[]): boolean {
  return activeDue.some((occurrence) => occurrence.kind === "alarm");
}

export function useAlarmAmbientInterruptionBridge(activeDue: readonly ActiveOccurrence[]): void {
  const hasActiveAlarm = hasActiveAlarmOccurrence(activeDue);

  useEffect(() => {
    if (hasActiveAlarm) {
      beginInterruption();
    } else {
      endInterruption();
    }
  }, [hasActiveAlarm]);
}
