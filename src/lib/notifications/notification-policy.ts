/**
 * Phase 7D.3a — pure notification-eligibility policy. Decides which
 * currently-active alarm occurrences are eligible for exactly one system-
 * notification attempt, from plain inputs only: no React, no DOM, no
 * `Notification` construction, no browser API of any kind. This module is
 * the sole place notification eligibility is *decided*; the future Phase
 * 7D.3b bridge is a thin browser adapter that only ever *acts* on what this
 * module returns.
 *
 * **Deliberately does not resolve alarms itself.** It never calls
 * `due-resolution.ts`/`resolveDueItems`, never inspects a missed
 * occurrence, and never computes anything about schedule/recurrence — its
 * only occurrence input is the caller-supplied `activeDue`, the exact same
 * authoritative array `useAlarmRuntime`/`AlarmRuntimeHost` already produce
 * and pass to the audio bridge and ringing surface. A missed (non-active)
 * occurrence structurally cannot appear here, since it is never a member of
 * `activeDue` in the first place.
 *
 * **Deliberately audio-independent** (an explicit, approved product
 * decision — see docs/ARCHITECTURE.md, "Phase 7D.3a"). Eligibility never
 * reads `soundId`, `ringDuration`, `currentAudioOwnerKey`, or
 * `audioAttemptedKeys` — a Sound Off alarm with `notify: true` is exactly
 * as eligible as any other. No audio-related parameter exists anywhere in
 * this module's API, by design, not merely by omission.
 *
 * **No module-level mutable state.** `attemptedKeys` (the session-only,
 * one-attempt-per-occurrence dedup set) is supplied by the caller on every
 * evaluation, never owned or persisted here — the future 7D.3b bridge holds
 * that `Set` (mirroring `audioAttemptedKeys`'s own "lives in the caller,
 * never this module" shape), so this module stays a pure function of its
 * arguments, trivially testable without any bridge/React setup.
 */

import type { ActiveOccurrence } from "@/lib/scheduling/ringing-coordinator";
import type { ScheduledItemKind } from "@/lib/scheduling/scheduled-item";
import type { NotificationCapabilityState } from "./notification-capability";

export type NotificationEligibilityInput = {
  /** The authoritative ringing runtime's current active occurrences — never independently resolved here. */
  readonly activeDue: readonly ActiveOccurrence[];
  /** `document.hidden`/`document.visibilityState === "hidden"`, read by the caller — never read here. */
  readonly documentHidden: boolean;
  /** `resolveNotificationCapability()`'s current result, read by the caller — never read here. Only `"granted"` can ever produce eligible keys. */
  readonly capability: NotificationCapabilityState;
  /** Occurrence keys that have already had one notification attempt this page session — supplied by the caller, never mutated or retained here. */
  readonly attemptedKeys: ReadonlySet<string>;
};

/**
 * Returns the occurrence keys eligible for exactly one notification
 * attempt right now, in `activeDue`'s own order. Eligible when, and only
 * when: the occurrence is present in `activeDue`; its snapshotted
 * `notify === true`; `documentHidden === true`; `capability === "granted"`;
 * and its `occurrenceKey` is not already in `attemptedKeys`.
 *
 * **Approved visible→hidden behavior (Phase 7D planning, Decision 1):** an
 * occurrence that first became active while the document was visible is
 * simply not eligible on that evaluation (`documentHidden` false) — it is
 * never marked attempted merely for having been evaluated while visible
 * (this function is stateless and never mutates `attemptedKeys`), so a
 * *later* evaluation of the exact same still-active occurrence, once the
 * document has since become hidden, correctly becomes eligible. The future
 * bridge realizes this by re-evaluating on every `visibilitychange`, not
 * only on `activeDue` changes — this function itself is agnostic to *why*
 * it's being called again, and returns the same answer either way, given
 * the same inputs.
 */
export function resolveNotificationEligibleKeys(input: NotificationEligibilityInput): readonly string[] {
  if (!input.documentHidden) return [];
  if (input.capability !== "granted") return [];

  const eligible: string[] = [];
  for (const occurrence of input.activeDue) {
    if (!occurrence.notify) continue;
    if (input.attemptedKeys.has(occurrence.occurrenceKey)) continue;
    eligible.push(occurrence.occurrenceKey);
  }
  return eligible;
}

/**
 * Foundation for Phase 7D.3b's stale-notification cleanup — identifies
 * which currently-open notification keys (`openKeys`, keyed by
 * `occurrenceKey`) no longer correspond to any occurrence in `activeDue`
 * (e.g. because it was Dismissed/Dismissed-All'd, the only ways anything
 * ever leaves `activeDue`). Purely a key-set diff: takes no `Notification`
 * object, calls no browser API, and never itself closes anything — the
 * future bridge is solely responsible for calling `.close()` on whatever
 * keys this identifies as stale, and for retaining/discarding the actual
 * `Notification` objects.
 */
export function resolveStaleNotificationKeys(
  activeDue: readonly ActiveOccurrence[],
  openKeys: ReadonlySet<string>,
): readonly string[] {
  const activeKeys = new Set(activeDue.map((occurrence) => occurrence.occurrenceKey));
  const stale: string[] = [];
  for (const key of openKeys) {
    if (!activeKeys.has(key)) stale.push(key);
  }
  return stale;
}

/** Phase 7E.2 — kind-aware, per the Phase 7E.1 freeze (docs/ARCHITECTURE.md): an Alarm notification and a Reminder notification must not read identically. Alarm's own title/behavior is completely unchanged from Phase 7D.3b. */
const NOTIFICATION_TITLE: Record<ScheduledItemKind, string> = {
  alarm: "Alarm · igniWatch",
  reminder: "Reminder · igniWatch",
};

export type NotificationContent = {
  readonly title: string;
  readonly body: string;
  readonly tag: string;
};

/**
 * Phase 7D.3b — pure notification title/body/tag construction, extracted
 * so it's directly unit-testable without any browser `Notification` object
 * or React rendering. Takes the occurrence's own `occurrenceKey`/`label`/`kind`
 * (never a live definition lookup — `ActiveOccurrence.kind` is itself an
 * activation-time snapshot, already frozen since Phase 7C2.2, so this
 * function is stable against a definition edited after activation exactly
 * like `label` already is) plus an already-formatted time string — the
 * caller computes that via the existing, unmodified
 * `formatRingingOccurrenceTime` (`ringing-presentation.ts`), so this module
 * never becomes a second time-formatting implementation and has no
 * `timeZone`/`hourFormat`-shaped parameter of its own.
 *
 * **Phase 7E.2 — kind-aware title, per the Phase 7E.1 freeze.** Body
 * logic is deliberately unchanged/shared for both kinds: a Reminder's
 * `label` is guaranteed non-empty by domain validation
 * (`normalizeLabel`/`isValidScheduledItemDefinition`), so the existing
 * `label ? label : formattedOccurrenceTime` fallback already resolves to
 * "use the message" for every real Reminder occurrence without any new
 * branch — the time-fallback path remains reachable only for an unlabeled
 * Alarm, exactly as before. `tag` is intentionally left as the existing
 * `igniwatch-alarm-` prefix regardless of `kind` — it is an internal,
 * never-user-visible OS-level dedup key, not display content, so there is
 * no product reason to make it kind-aware.
 */
export function resolveNotificationContent(
  occurrence: Pick<ActiveOccurrence, "occurrenceKey" | "label" | "kind">,
  formattedOccurrenceTime: string,
): NotificationContent {
  return {
    title: NOTIFICATION_TITLE[occurrence.kind],
    body: occurrence.label ? occurrence.label : formattedOccurrenceTime,
    tag: `igniwatch-alarm-${occurrence.occurrenceKey}`,
  };
}
