/**
 * Pure alarm ringing coordinator (Phase 7C2.1) — decides which due
 * occurrences are currently active and which single one, if any, is
 * entitled to the one shared audible turn. No Web Audio, no React, no
 * timers, no persistence, no `Date.now()` — every input is supplied by
 * the caller, matching the discipline every other pure module in this
 * directory already follows.
 *
 * This module receives occurrences **already classified as due** by
 * `due-resolution.ts`'s `resolveDueItems` — it never computes recurrence,
 * wall-clock dates, DST, the grace window, or missed status itself. Those
 * remain entirely in `occurrence.ts`/`due-resolution.ts`.
 *
 * **State is in-memory only, deliberately never persisted** — a page
 * reload always starts a fresh, empty coordinator, re-derived purely from
 * whatever the current persisted definitions and `resolveDueItems` say is
 * due *right now*. This is what lets an unacknowledged occurrence still
 * within its grace window legitimately reconstruct and receive a fresh
 * audio turn after a reload, and is why this module has no `resolveStored*`
 * counterpart the way `persistence.ts` does for definitions.
 *
 * **Terminology, deliberately not `primaryOccurrenceKey`:** there is no
 * "primary" *visual* occurrence — every entry in `activeDue` is visually
 * equal. `currentAudioOwnerKey` names exactly what it is: which one
 * currently owns the one shared audible turn, distinct from which ones are
 * merely visible. See docs/ARCHITECTURE.md, "Phase 7C2 — Alarm Firing &
 * Ringing Runtime: Planning" for the full architecture writeup and the
 * hardening-pass correction this naming reflects.
 *
 * **Acknowledgement boundary:** nothing in this module ever writes
 * `lastHandledOccurrenceKey` or calls `acknowledgeOccurrence` — that stays
 * the orchestration layer's job (Phase 7C2.2), paired with `dismissOccurrence`/
 * `dismissAll` one level up. Audio completing or failing never implies
 * acknowledgement either — a finite ring's natural end only ever changes
 * *audio ownership*, never `activeDue` membership.
 */

import { resolveDueItems, type DueOccurrenceResolution } from "./due-resolution";
import { DEFAULT_COMPLETION_SOUND, type CompletionSoundId } from "@/lib/audio/completion-sounds";
import { DEFAULT_RING_DURATION, type RingDurationId } from "@/lib/audio/alarm-schedule";
import type { ScheduledItemDefinition, ScheduledItemKind } from "./scheduled-item";

export type { DueOccurrenceResolution } from "./due-resolution";

/**
 * A denormalized snapshot of one due occurrence, captured at the moment it
 * first becomes active — `label`/`soundId`/`ringDuration` are copied from
 * the definition as it was *then*, not re-read live, so an occurrence stays
 * displayable/dismissible even if its source definition is later deleted.
 * `soundId`/`ringDuration` are always resolved to a concrete value here
 * (falling back to the same `DEFAULT_COMPLETION_SOUND`/`DEFAULT_RING_DURATION`
 * every other per-item-override boundary in this codebase already falls
 * back to) — this module needs a concrete `soundId` to decide the Sound Off
 * case, and "undefined means use the global preference" is an audio-layer
 * concern, not a scheduling one.
 */
export type ActiveOccurrence = {
  readonly definitionId: string;
  readonly occurrenceKey: string;
  readonly occurrenceInstant: number;
  readonly kind: ScheduledItemKind;
  readonly label: string;
  readonly soundId: CompletionSoundId;
  readonly ringDuration: RingDurationId;
  /**
   * Phase 7D.3a — the definition's `notify` preference, snapshotted at the
   * same activation moment as `label`/`soundId`/`ringDuration` above, for
   * the identical reason: an edit to the alarm's notify preference while
   * this occurrence is already active must never retroactively change
   * whether *this* occurrence is notification-eligible. A future occurrence
   * of the same definition (a different `occurrenceKey`) picks up whatever
   * `notify` value the definition holds at *its own* activation time. Read,
   * not written, by `lib/notifications/notification-policy.ts` — this
   * module itself has no notification-eligibility logic of its own.
   */
  readonly notify: boolean;
};

export type RingingCoordinatorState = {
  /** Ordered `occurrenceInstant` ascending, ties broken by `occurrenceKey` — see `compareActiveOccurrences`. Unique by `occurrenceKey`. */
  readonly activeDue: readonly ActiveOccurrence[];
  /** The one occurrence currently entitled to the shared audible turn, or `null` if none is owed one right now (nothing active, or every active occurrence has already had/forfeited its turn this activation). */
  readonly currentAudioOwnerKey: string | null;
  /** Occurrence keys that have already consumed (or, for a Sound Off occurrence, instantly forfeited) their one automatic audio turn this activation. Only ever grows within one coordinator lifetime — never persisted, never reset except by constructing a fresh state (e.g. on reload). */
  readonly audioAttemptedKeys: ReadonlySet<string>;
};

export function createInitialRingingCoordinatorState(): RingingCoordinatorState {
  return { activeDue: [], currentAudioOwnerKey: null, audioAttemptedKeys: new Set() };
}

/** `occurrenceInstant` ascending; exact ties broken deterministically by `occurrenceKey` (ordinary string comparison) — never insertion order, which would be an accident of iteration, not a real fact about the occurrences. */
function compareActiveOccurrences(a: ActiveOccurrence, b: ActiveOccurrence): number {
  if (a.occurrenceInstant !== b.occurrenceInstant) return a.occurrenceInstant - b.occurrenceInstant;
  if (a.occurrenceKey < b.occurrenceKey) return -1;
  if (a.occurrenceKey > b.occurrenceKey) return 1;
  return 0;
}

function toActiveOccurrence(resolution: DueOccurrenceResolution): ActiveOccurrence {
  const { definition } = resolution;
  return {
    definitionId: definition.id,
    occurrenceKey: resolution.occurrenceKey,
    occurrenceInstant: resolution.occurrenceInstant,
    kind: definition.kind,
    label: definition.label,
    soundId: definition.soundId ?? DEFAULT_COMPLETION_SOUND,
    ringDuration: definition.ringDuration ?? DEFAULT_RING_DURATION,
    notify: definition.notify,
  };
}

/**
 * If no audio owner is currently set, scans `activeDue` (earliest first)
 * for the first occurrence not already in `audioAttemptedKeys`. A Sound
 * Off candidate (`soundId === "none"`) is marked attempted and skipped in
 * the same pass — it can never itself become `currentAudioOwnerKey` — so
 * the scan continues until either a real audible candidate is found (it
 * becomes the new owner) or every remaining candidate has been exhausted
 * (owner stays `null`, e.g. an "Until Stopped" owner is already set and
 * this function is a no-op, or every active occurrence has already had
 * its turn). Never mutates the caller's `state` or its `audioAttemptedKeys`
 * set — returns the same `state` reference untouched when nothing changes.
 */
function promoteNextOwner(state: RingingCoordinatorState): RingingCoordinatorState {
  if (state.currentAudioOwnerKey !== null) return state;

  const sorted = [...state.activeDue].sort(compareActiveOccurrences);
  const attempted = new Set(state.audioAttemptedKeys);
  let newOwnerKey: string | null = null;
  let changed = false;

  for (const occurrence of sorted) {
    if (attempted.has(occurrence.occurrenceKey)) continue;
    attempted.add(occurrence.occurrenceKey);
    changed = true;
    if (occurrence.soundId !== "none") {
      newOwnerKey = occurrence.occurrenceKey;
      break;
    }
  }

  if (!changed) return state;
  return { ...state, currentAudioOwnerKey: newOwnerKey, audioAttemptedKeys: attempted };
}

/**
 * Merges newly-due occurrences into `activeDue` by **union**, never
 * replacement — an occurrence already present (by `occurrenceKey`) is left
 * exactly as it is, so repeated reconciliation of the same due occurrence
 * (the normal case: `resolveDueItems` re-reports the same due item every
 * 1Hz tick until it's dismissed) is idempotent and never duplicates an
 * entry or disturbs its position/attempted state. An occurrence already in
 * `activeDue` that is *absent* from this call's `dueOccurrences` (e.g. a
 * transient clock-rollback blip) is never removed here — only
 * `dismissOccurrence`/`dismissAll` ever remove anything. Always attempts a
 * promotion afterward (even when nothing new was added), so a coordinator
 * left ownerless by a prior transition still gets a chance to pick up an
 * eligible candidate on the very next tick.
 */
export function reconcileDue(state: RingingCoordinatorState, dueOccurrences: readonly DueOccurrenceResolution[]): RingingCoordinatorState {
  const existingKeys = new Set(state.activeDue.map((occurrence) => occurrence.occurrenceKey));
  const additions: ActiveOccurrence[] = [];

  for (const resolution of dueOccurrences) {
    if (existingKeys.has(resolution.occurrenceKey)) continue;
    existingKeys.add(resolution.occurrenceKey);
    additions.push(toActiveOccurrence(resolution));
  }

  if (additions.length === 0) return promoteNextOwner(state);

  const activeDue = [...state.activeDue, ...additions].sort(compareActiveOccurrences);
  return promoteNextOwner({ ...state, activeDue });
}

/**
 * Removes exactly the requested occurrence from `activeDue`, preserving
 * every other active occurrence untouched. If it was the audio owner,
 * clears ownership and immediately attempts to promote the next eligible
 * candidate. `audioAttemptedKeys` is **not** pruned on dismissal — the key
 * is permanently unique (it encodes one specific `occurrenceInstant`) and
 * can never legitimately reappear as a "new" occurrence needing its own
 * turn, so retaining it is simpler and equally correct. A no-op (returns
 * `state` unchanged) if `occurrenceKey` isn't currently active. Performs no
 * persistence, no `lastHandledOccurrenceKey` write, no audio call — purely
 * a state transition; the orchestration layer (Phase 7C2.2) is responsible
 * for translating this into the real acknowledgement and audio-stop side
 * effects.
 */
export function dismissOccurrence(state: RingingCoordinatorState, occurrenceKey: string): RingingCoordinatorState {
  if (!state.activeDue.some((occurrence) => occurrence.occurrenceKey === occurrenceKey)) return state;

  const activeDue = state.activeDue.filter((occurrence) => occurrence.occurrenceKey !== occurrenceKey);
  const wasOwner = state.currentAudioOwnerKey === occurrenceKey;
  const next: RingingCoordinatorState = {
    activeDue,
    currentAudioOwnerKey: wasOwner ? null : state.currentAudioOwnerKey,
    audioAttemptedKeys: state.audioAttemptedKeys,
  };
  return wasOwner ? promoteNextOwner(next) : next;
}

/**
 * Clears every active occurrence and audio ownership in one step. Also
 * clears `audioAttemptedKeys` — with `activeDue` empty, there is no
 * remaining activation state left to protect, and (per `dismissOccurrence`'s
 * own reasoning) a cleared key can never legitimately reappear anyway,
 * so retaining it would only be dead weight. A no-op (returns `state`
 * unchanged) if already coherently empty.
 */
export function dismissAll(state: RingingCoordinatorState): RingingCoordinatorState {
  if (state.activeDue.length === 0 && state.currentAudioOwnerKey === null) return state;
  return { activeDue: [], currentAudioOwnerKey: null, audioAttemptedKeys: new Set() };
}

/**
 * Reports that the audio session for `occurrenceKey` finished on its own
 * (a finite ring duration naturally expired) — never called for a Dismiss-
 * driven stop, which goes through `dismissOccurrence` instead. **Guarded
 * against stale callbacks**: if `occurrenceKey` is not the *current* audio
 * owner (e.g. it was superseded by a Dismiss before this callback arrived,
 * or it's simply out of date), this is a no-op that never disturbs whatever
 * the real current owner is. When it *is* the current owner, ownership is
 * cleared and the next eligible candidate is promoted — the completed
 * occurrence itself stays in `activeDue`, visible and silent, exactly as
 * before; this function never removes it and never implies acknowledgement.
 */
export function audioTurnFinished(state: RingingCoordinatorState, occurrenceKey: string): RingingCoordinatorState {
  if (state.currentAudioOwnerKey !== occurrenceKey) return state;
  return promoteNextOwner({ ...state, currentAudioOwnerKey: null });
}

// --- Runtime orchestration planning (Phase 7C2.2) --------------------------
//
// The three functions below are still pure — no React, no persistence, no
// `Date.now()` — but they compose the coordinator primitives above with
// `resolveDueItems` (and, for the two dismiss planners, describe what the
// *caller* must separately persist) specifically for `useAlarmRuntime`'s
// benefit. Kept in this file rather than a new one since they operate
// exclusively on `RingingCoordinatorState` and add no new domain concept —
// the same "extend the approved module additively" precedent `occurrence.ts`
// set when it gained `updateScheduledItem` in Phase 7C1 without reopening
// Phase 7B.

/**
 * One full reconciliation pass: resolves due/missed occurrences from the
 * given definitions/now/timeZone via the existing, unmodified
 * `resolveDueItems`, then unions the due ones into `state` via
 * `reconcileDue`. Missed occurrences are computed (since `resolveDueItems`
 * always returns both) but deliberately discarded — acting on them is a
 * Phase 7D concern, not 7C2.2's.
 */
export function reconcileAlarmRuntime(
  state: RingingCoordinatorState,
  definitions: readonly ScheduledItemDefinition[],
  now: number,
  timeZone: string,
): RingingCoordinatorState {
  const { due } = resolveDueItems(definitions, now, timeZone);
  return reconcileDue(state, due);
}

/**
 * Decides what a single Dismiss needs to persist: looks up which
 * definition owns `occurrenceKey` within the given `state`, returning
 * `null` if it isn't currently active (nothing to dismiss). Deliberately
 * returns only the acknowledgement target, **not** a pre-computed next
 * `RingingCoordinatorState` — the caller applies the actual removal via
 * `dismissOccurrence` inside a React functional state update (`setState((latest)
 * => dismissOccurrence(latest, occurrenceKey))`), so the removal is always
 * computed against whatever the true latest coordinator state is at apply
 * time, never a possibly-stale snapshot captured earlier. This function
 * itself never touches persistence.
 */
export function planDismissOccurrence(state: RingingCoordinatorState, occurrenceKey: string): { readonly definitionId: string } | null {
  const occurrence = state.activeDue.find((entry) => entry.occurrenceKey === occurrenceKey);
  return occurrence ? { definitionId: occurrence.definitionId } : null;
}

/**
 * Decides what Dismiss All needs to persist, for exactly the occurrences
 * active in the given `state` — a snapshot of "what the user actually saw
 * when they clicked Dismiss All," never re-read later. Like
 * `planDismissOccurrence`, returns only the acknowledgement targets, not a
 * pre-computed state — the caller removes each one via `dismissOccurrence`
 * inside a single functional state update, re-applied against the true
 * latest coordinator state. This is what guarantees an occurrence that
 * only joins `activeDue` *after* this snapshot was taken (e.g. a new alarm
 * becoming due in the same instant the user clicks Dismiss All) is never
 * touched by this plan and never accidentally acknowledged — it simply
 * isn't in the list this function returns, and the removal loop the caller
 * runs only ever removes keys from that list. No new pure *state-transition*
 * primitive was needed for this — the existing, already-tested single-
 * occurrence `dismissOccurrence`, applied once per snapshotted key, already
 * provides the exact safe semantics; the pure coordinator's own blanket
 * `dismissAll` above is deliberately not used here for this reason.
 */
export function planDismissAll(state: RingingCoordinatorState): ReadonlyArray<{ readonly definitionId: string; readonly occurrenceKey: string }> {
  return state.activeDue.map((occurrence) => ({ definitionId: occurrence.definitionId, occurrenceKey: occurrence.occurrenceKey }));
}
