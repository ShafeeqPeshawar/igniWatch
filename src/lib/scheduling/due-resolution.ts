/**
 * Due/missed reconciliation (Phase 7B) — the one pure function the
 * future Phase 7C scheduler hook calls every tick. Built entirely on
 * `getMostRecentOccurrenceAtOrBefore` (`occurrence.ts`), which is itself
 * bounded to at most 8 candidate calendar dates regardless of how long a
 * definition has existed — this is what keeps a recurring alarm enabled
 * for weeks while the tab was closed from ever requiring an unbounded
 * historical scan (the "IMPORTANT RECURRING MISSED-ITEM PROBLEM" Phase
 * 7A flagged explicitly).
 */

import { getMostRecentOccurrenceAtOrBefore } from "./occurrence";
import type { ScheduledItemDefinition } from "./scheduled-item";

/** 5 minutes — the Phase 7A-approved grace window. */
export const GRACE_WINDOW_MS = 5 * 60 * 1000;

export type OccurrenceResolution =
  | { status: "due"; definition: ScheduledItemDefinition; occurrenceInstant: number; occurrenceKey: string }
  | { status: "missed"; definition: ScheduledItemDefinition; occurrenceInstant: number; occurrenceKey: string }
  | { status: "none" };

/**
 * Classifies the single most relevant occurrence (if any) for one
 * definition. Boundary semantics, explicit and tested:
 *
 * - **Due**: `occurrenceInstant <= now` AND `now - occurrenceInstant <=
 *   graceWindowMs` (inclusive at exactly the grace boundary — an
 *   occurrence discovered at exactly 5:00 old is still Due, not Missed).
 * - **Missed**: `now - occurrenceInstant > graceWindowMs` (strictly
 *   beyond the window).
 * - **None**: disabled, no occurrence at/before `now` at all, or the
 *   occurrence's key already equals `definition.lastHandledOccurrenceKey`
 *   (already dismissed or missed-acknowledged — never re-surfaced).
 *
 * A disabled definition is filtered out here, before
 * `getMostRecentOccurrenceAtOrBefore` is even consulted — occurrence
 * math itself is agnostic to `enabled` (see `occurrence.ts`).
 */
export function resolveItemOccurrence(
  definition: ScheduledItemDefinition,
  now: number,
  timeZone: string,
  graceWindowMs: number = GRACE_WINDOW_MS,
): OccurrenceResolution {
  if (!definition.enabled) return { status: "none" };

  const recent = getMostRecentOccurrenceAtOrBefore(definition, now, timeZone);
  if (recent.status === "none") return { status: "none" };
  if (recent.key === definition.lastHandledOccurrenceKey) return { status: "none" };

  const age = now - recent.instant;
  if (age < 0) return { status: "none" }; // defensive: getMostRecentOccurrenceAtOrBefore already guarantees instant <= now

  if (age <= graceWindowMs) {
    return { status: "due", definition, occurrenceInstant: recent.instant, occurrenceKey: recent.key };
  }
  return { status: "missed", definition, occurrenceInstant: recent.instant, occurrenceKey: recent.key };
}

/**
 * The one function a scheduler tick calls: partitions every definition
 * into `due`/`missed` (definitions resolving to `"none"` are simply
 * absent from both lists — nothing to do for them right now).
 * `timeZone` is a single shared parameter, not per-definition, matching
 * the Phase 7A-approved "device-timezone-only" MVP decision (no per-item
 * IANA zone).
 */
export function resolveDueItems(
  definitions: readonly ScheduledItemDefinition[],
  now: number,
  timeZone: string,
  graceWindowMs: number = GRACE_WINDOW_MS,
): { due: OccurrenceResolution[]; missed: OccurrenceResolution[] } {
  const due: OccurrenceResolution[] = [];
  const missed: OccurrenceResolution[] = [];

  for (const definition of definitions) {
    const resolution = resolveItemOccurrence(definition, now, timeZone, graceWindowMs);
    if (resolution.status === "due") due.push(resolution);
    else if (resolution.status === "missed") missed.push(resolution);
  }

  return { due, missed };
}
