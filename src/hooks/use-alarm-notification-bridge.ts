"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { resolveNotificationCapability } from "@/lib/notifications/notification-capability";
import {
  resolveNotificationContent,
  resolveNotificationEligibleKeys,
  resolveStaleNotificationKeys,
} from "@/lib/notifications/notification-policy";
import { formatRingingOccurrenceTime } from "@/lib/scheduling/ringing-presentation";
import type { ActiveOccurrence } from "@/lib/scheduling/ringing-coordinator";
import type { HourFormat } from "@/lib/timezone/timezone-format";

const ALARMS_PATH = "/alarms";

type LatestSnapshot = {
  readonly activeDue: readonly ActiveOccurrence[];
  readonly hourFormat: HourFormat;
  readonly localTimeZone: string;
};

/**
 * Phase 7D.3b — the root alarm notification runtime bridge, structurally
 * parallel to `useAlarmAudioBridge` (Phase 7C2.4). A thin browser adapter
 * only: every eligibility *decision* is delegated to the pure
 * `resolveNotificationEligibleKeys`/`resolveStaleNotificationKeys`
 * (`lib/notifications/notification-policy.ts`, Phase 7D.3a) — this module
 * only ever *acts* on what those return (constructs/closes real
 * `Notification` objects, wires click/focus/navigate). It never resolves
 * alarms itself, never calls `useAlarmRuntime()`/`resolveDueItems`/
 * `useAlarms()`, and never mutates coordinator state — its only occurrence
 * input is the `activeDue` array the caller (`AlarmRuntimeHost`) already
 * holds from its own single `useAlarmRuntime()` call.
 *
 * **Must be called from exactly one place** (`AlarmRuntimeHost`, alongside
 * its one `useAlarmAudioBridge` call) for the same reason every other
 * runtime-adjacent hook in this codebase must be: a second concurrent
 * instance would independently track its own `attemptedKeys`/
 * `openNotifications`, double-notifying and double-closing against the one
 * real, shared, page-global `Notification` surface.
 *
 * **State, deliberately session-only, ref-owned, never module-level.**
 * Unlike the shared calendar-alarm `AudioContext` singleton (which
 * genuinely needs to be shared between `AlarmFormDialog`'s Save-priming
 * gesture and this bridge, and so lives at module scope), nothing else in
 * the tree ever needs to read or share `attemptedKeysRef`/
 * `openNotificationsRef` — the single `AlarmRuntimeHost` mount is already
 * the complete ownership guarantee, so an ordinary `useRef` is the smallest
 * correct choice: `attemptedKeysRef` (`Set<string>`, one-attempt-per-
 * occurrence-per-session dedup, never persisted) and `openNotificationsRef`
 * (`Map<occurrenceKey, Notification>`, populated only after a successful
 * construction, read by the stale-close pass so an in-app Dismiss/Dismiss
 * All can close the corresponding OS notification).
 *
 * **Effect/ref architecture, deliberately layered to avoid three failure
 * modes at once — a stale-closure bug in the mount-scoped listener, a
 * needlessly re-registered listener on every `activeDue` tick, and (Phase
 * 7D.3b hardening, post-human-review) the retained-notification unmount
 * cleanup accidentally depending on a value that isn't provably permanent:**
 *
 * 1. A dependency-less `useEffect` (runs after every render, cheapest
 *    possible "keep a ref in sync" pattern) writes the render's current
 *    `{activeDue, hourFormat, localTimeZone}` into `latestRef`, and the
 *    render's current `router` (from `next/navigation`'s `useRouter()`)
 *    into a separate `routerRef`. Writing to a ref inside an effect is
 *    safe (unlike reading/writing one during render, which this
 *    codebase's lint config forbids) — these are the only places any of
 *    these values are ever assigned into a ref.
 * 2. `runNotificationPass` (`useCallback`, deps `[]` — genuinely, provably
 *    stable, not merely assumed to be) always reads `latestRef.current`
 *    rather than closing over `activeDue`/`hourFormat`/`localTimeZone`
 *    directly — this is what lets the *same* function be called safely
 *    from both an effect that legitimately has fresh values in its own
 *    closure (below) and a mount-scoped listener whose closure is frozen
 *    at the moment it was registered. Its one `onclick` handler reads
 *    `routerRef.current` rather than closing over `router` — navigation
 *    stays current without making the whole pass (and, critically, the
 *    unmount-cleanup effect below) depend on `router`'s own identity.
 *    This is a deliberate separation of responsibilities: click/navigation
 *    behavior may depend on `router`; retained-notification lifecycle
 *    cleanup must not, since `useRouter()`'s reference stability across
 *    every possible render (including after this very bridge's own
 *    `router.push` call) was never something to build a lifecycle
 *    guarantee on top of.
 * 3. One `useEffect` keyed on `[activeDue, runNotificationPass]` calls
 *    `runNotificationPass()` whenever the authoritative `activeDue`
 *    reference changes (a genuine activation or removal — never a routine
 *    tick, per `ringing-coordinator.ts`'s own reference-stability
 *    guarantee) — this is what makes an alarm becoming active *while
 *    already hidden* notify immediately, without waiting for a
 *    `visibilitychange`.
 * 4. One more `useEffect`, deps `[runNotificationPass]` — since that
 *    callback's identity is now genuinely permanent (empty deps), this
 *    effect registers its `visibilitychange` listener exactly once for the
 *    bridge's whole mounted lifetime and its cleanup can only ever run on
 *    true unmount, never on an ordinary re-render for any reason. That
 *    cleanup closes every still-open retained notification and clears the
 *    map.
 *
 * **Why a second, near-simultaneous trigger (an `activeDue` change and a
 * `visibilitychange` landing close together) can never double-notify:**
 * both paths funnel through the identical, synchronous `runNotificationPass`
 * — `attemptedKeysRef` is checked and then immediately updated (an
 * occurrence is marked attempted *before* `new Notification(...)` is even
 * called) within one synchronous pass over `activeDue`, and JavaScript's
 * single-threaded execution means one call to `runNotificationPass` always
 * fully completes (including every `attemptedKeysRef.current.add(...)`)
 * before another can begin — `attemptedKeysRef` is therefore the final,
 * sufficient dedup guard with no risk of two passes interleaving.
 */
export function useAlarmNotificationBridge(
  activeDue: readonly ActiveOccurrence[],
  hourFormat: HourFormat,
  localTimeZone: string,
): void {
  const router = useRouter();
  const attemptedKeysRef = useRef<Set<string>>(new Set());
  const openNotificationsRef = useRef<Map<string, Notification>>(new Map());
  const latestRef = useRef<LatestSnapshot>({ activeDue, hourFormat, localTimeZone });
  // Kept separate from `latestRef` on purpose — see the doc comment above:
  // only the click handler ever reads this; the unmount-cleanup effect
  // below must never depend on it.
  const routerRef = useRef(router);

  useEffect(() => {
    latestRef.current = { activeDue, hourFormat, localTimeZone };
    routerRef.current = router;
  });

  const runNotificationPass = useCallback(() => {
    const current = latestRef.current;

    // 1. Close any retained notification whose occurrence is no longer
    // active — the only ways an occurrence ever leaves activeDue are
    // dismissOccurrence/dismissAll, so this single diff-based pass
    // correctly covers both Dismiss and Dismiss All with no special-casing.
    const staleKeys = resolveStaleNotificationKeys(current.activeDue, new Set(openNotificationsRef.current.keys()));
    for (const key of staleKeys) {
      openNotificationsRef.current.get(key)?.close();
      openNotificationsRef.current.delete(key);
    }

    // 2. Evaluate eligibility fresh — document visibility and notification
    // capability are both read live, never cached, exactly like every
    // other "browser is sole authority" read already established in this
    // codebase's notification-capability layer.
    const eligibleKeys = resolveNotificationEligibleKeys({
      activeDue: current.activeDue,
      documentHidden: document.hidden,
      capability: resolveNotificationCapability(),
      attemptedKeys: attemptedKeysRef.current,
    });
    if (eligibleKeys.length === 0) return;

    // 3. Attempt each eligible occurrence — resolved back against the same
    // activeDue snapshot the policy was given, never a second alarm lookup
    // path (no live ScheduledItemDefinition is ever read here).
    for (const occurrenceKey of eligibleKeys) {
      const occurrence = current.activeDue.find((candidate) => candidate.occurrenceKey === occurrenceKey);
      if (!occurrence) continue;

      // Marked attempted immediately BEFORE construction — guarantees at
      // most one construction attempt per occurrenceKey ever, even if the
      // constructor throws synchronously below.
      attemptedKeysRef.current.add(occurrenceKey);

      try {
        const formattedTime = formatRingingOccurrenceTime(occurrence, current.localTimeZone, current.hourFormat);
        const content = resolveNotificationContent(occurrence, formattedTime);
        const notification = new Notification(content.title, { body: content.body, tag: content.tag, silent: false });

        notification.onclick = () => {
          window.focus();
          notification.close();
          openNotificationsRef.current.delete(occurrenceKey);
          if (window.location.pathname !== ALARMS_PATH) {
            routerRef.current.push(ALARMS_PATH);
          }
        };

        openNotificationsRef.current.set(occurrenceKey, notification);
      } catch {
        // Construction failed — never retried (already marked attempted
        // above), never affects any sibling occurrence's own attempt (each
        // iteration has its own try/catch), and degrades silently to the
        // existing in-app ringing surface/audio, matching this codebase's
        // established audio-adjacent best-effort convention
        // (primeAlarmAudio/attemptResumeIfSuspended, use-alarm-audio-bridge.ts).
      }
    }
    // Deliberately empty — see the doc comment above. This callback
    // references only refs (exempt from exhaustive-deps) and module-level
    // imports, never `router` itself, so its identity is genuinely
    // permanent: the visibilitychange/unmount-cleanup effect below keys
    // directly off this callback's own identity.
  }, []);

  useEffect(() => {
    runNotificationPass();
  }, [activeDue, runNotificationPass]);

  useEffect(() => {
    function handleVisibilityChange() {
      runNotificationPass();
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    // Captured once here (not re-read inside the cleanup below) purely to
    // satisfy react-hooks/exhaustive-deps's ref-in-cleanup check — this ref
    // is never reassigned anywhere in this hook (only ever mutated in place
    // via .set/.delete/.clear), so `openNotifications` and
    // `openNotificationsRef.current` are always the exact same Map object,
    // with or without this capture; the cleanup below still sees whatever
    // is in the map at the moment it actually runs.
    const openNotifications = openNotificationsRef.current;
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      // Unmount cleanup only — closes whatever is still open and clears the
      // map. Never acknowledges/dismisses anything and never mutates
      // attemptedKeysRef (no persistence of any kind is attempted here).
      for (const notification of openNotifications.values()) {
        notification.close();
      }
      openNotifications.clear();
    };
  }, [runNotificationPass]);
}
