/**
 * Pure display-text formatting for the Phase 7C2.3 ringing surface —
 * composes the existing `formatZoneTime` (never a second time-formatting
 * implementation) with `ActiveOccurrence` snapshot data. Never reads a
 * live `ScheduledItemDefinition` — the Phase 7C2.2 audit froze every
 * `ActiveOccurrence` field (including `label`) as an activation-time
 * snapshot, consistently, for every consumer including this one. No
 * React, no DOM.
 */

import { formatZoneTime, type HourFormat } from "@/lib/timezone/timezone-format";
import type { ActiveOccurrence } from "./ringing-coordinator";
import type { ScheduledItemKind } from "./scheduled-item";

/** "Alarm ringing" (one active occurrence) / "N alarms ringing" (more than one) — the surface's persistent visible heading. */
export function formatRingingHeading(activeCount: number): string {
  return activeCount > 1 ? `${activeCount} alarms ringing` : "Alarm ringing";
}

/**
 * Phase 7E.2 — the frozen single-occurrence active heading by kind
 * (docs/ARCHITECTURE.md, "Phase 7E.1"): Alarm reads **"Alarm ringing"**
 * (identical to `formatRingingHeading(1)`, kept as a separate function
 * rather than merged into it — see below), Reminder reads **"Reminder
 * due"**, never "ringing."
 *
 * **Deliberately does not handle counts or mixed Alarm+Reminder groups.**
 * `formatRingingHeading` above already owns the multi-occurrence Alarm
 * heading ("N alarms ringing"), wired into the live `AlarmRingingSurface`;
 * extending it to also cover a mixed count (e.g. one Alarm + two Reminders
 * simultaneously active) is a genuine presentation-design question this
 * module has no basis to guess at yet — explicitly deferred to Phase 7E.4,
 * per the Phase 7E.1 freeze's own instruction not to guess at
 * undecided mixed-heading wording. This function is therefore scoped to
 * exactly the case that's already unambiguous: a single active occurrence
 * of a known kind. Not yet wired into any component this phase.
 */
export function resolveActiveOccurrenceHeading(kind: ScheduledItemKind): string {
  return kind === "reminder" ? "Reminder due" : "Alarm ringing";
}

function summarizeKinds(occurrences: readonly ActiveOccurrence[]): "alarm" | "reminder" | "mixed" {
  const hasAlarm = occurrences.some((occurrence) => occurrence.kind === "alarm");
  const hasReminder = occurrences.some((occurrence) => occurrence.kind === "reminder");
  if (hasAlarm && hasReminder) return "mixed";
  return hasReminder ? "reminder" : "alarm";
}

/**
 * Phase 7E.4 — the surface's persistent heading for the CURRENT active set,
 * now kind-aware. A single occurrence delegates straight to
 * `resolveActiveOccurrenceHeading` above (identical wording). Multiple of
 * a uniform kind extend that same wording family with a count — "N alarms
 * ringing" (byte-identical to `formatRingingHeading`'s own multi-count
 * text, which stays frozen/untouched for its existing callers/tests) or
 * "N reminders due." A genuinely mixed active set has no single truthful
 * verb (neither "ringing" nor "due" describes both), so it gets its own
 * deliberately kind-neutral wording — new presentation ground this phase,
 * since nothing existed for this case before. `formatRingingHeading`
 * itself is never modified; this is an additive sibling the ringing
 * surface now calls instead.
 */
export function resolveActiveSurfaceHeading(occurrences: readonly ActiveOccurrence[]): string {
  if (occurrences.length === 0) return "";
  if (occurrences.length === 1) return resolveActiveOccurrenceHeading(occurrences[0].kind);
  const kinds = summarizeKinds(occurrences);
  if (kinds === "alarm") return `${occurrences.length} alarms ringing`;
  if (kinds === "reminder") return `${occurrences.length} reminders due`;
  return `${occurrences.length} items active`;
}

/**
 * Phase 7E.4 — the kind-aware counterpart to `formatRingingAnnouncement`
 * (which stays frozen/untouched, always says "Alarm ringing," for its own
 * existing callers/tests). Same shape and gating rules as the original
 * (caller decides *when* to announce; this only decides the words), but a
 * single occurrence now uses `resolveActiveOccurrenceHeading` instead of
 * a hardcoded "Alarm ringing" literal, so a screen reader never announces
 * a Reminder as an Alarm. Multiple occurrences collapse to
 * `resolveActiveSurfaceHeading`'s own text, kept consistent with the
 * visible heading rather than a second, independently-worded count phrase.
 */
export function resolveActiveSurfaceAnnouncement(
  occurrences: readonly ActiveOccurrence[],
  timeZone: string,
  hourFormat: HourFormat,
): string {
  if (occurrences.length === 0) return "";
  if (occurrences.length > 1) return `${resolveActiveSurfaceHeading(occurrences)}.`;
  const [only] = occurrences;
  const heading = resolveActiveOccurrenceHeading(only.kind);
  const time = formatRingingOccurrenceTime(only, timeZone, hourFormat);
  return only.label ? `${heading}, ${time}, ${only.label}.` : `${heading}, ${time}.`;
}

/** The three possible ringing-surface document titles — exported as named constants (rather than inline literals) so `AlarmRingingSurface` can recognize "is `document.title` currently one of ours" without duplicating the strings. */
export const RINGING_DOCUMENT_TITLE_ALARM = "Alarm ringing · igniWatch";
export const RINGING_DOCUMENT_TITLE_REMINDER = "Reminder due · igniWatch";
export const RINGING_DOCUMENT_TITLE_MIXED = "Alarm & Reminder active · igniWatch";

/**
 * Phase 7E.4 — the fixed, count-independent `document.title` while the
 * ringing surface is active, kind-aware. An all-Alarm active set keeps
 * the exact frozen literal (`RINGING_DOCUMENT_TITLE_ALARM`, unchanged
 * regardless of how many alarms — this was always count-independent, so
 * deriving it from the count-aware heading above would have been a
 * regression). An all-Reminder set gets its own equally fixed title.
 * A mixed set gets one deterministic, truthful fallback — never
 * recomputed per-tick beyond what the active set's kind composition
 * actually requires.
 */
export function resolveRingingDocumentTitle(occurrences: readonly ActiveOccurrence[]): string {
  const kinds = summarizeKinds(occurrences);
  if (kinds === "alarm") return RINGING_DOCUMENT_TITLE_ALARM;
  if (kinds === "reminder") return RINGING_DOCUMENT_TITLE_REMINDER;
  return RINGING_DOCUMENT_TITLE_MIXED;
}

/**
 * Phase 7E.4 — the bulk-acknowledgement button's wording. An all-Alarm
 * active set keeps the exact frozen literal, "Dismiss All" (byte-identical
 * to before this phase). An all-Reminder set reads "Done all," matching
 * the individual "Done" verb. A genuinely mixed set uses "Clear all" —
 * kind-neutral, never falsely implying every active occurrence is an
 * Alarm (or a Reminder). The underlying action is unchanged in every
 * case: the runtime's own `dismissAll`, already kind-agnostic.
 */
export function resolveBulkActionLabel(occurrences: readonly ActiveOccurrence[]): string {
  const kinds = summarizeKinds(occurrences);
  if (kinds === "alarm") return "Dismiss All";
  if (kinds === "reminder") return "Done all";
  return "Clear all";
}

/** The occurrence's own fixed instant, formatted per the shared 12/24-hour preference — never a recomputed "next occurrence," since a ringing occurrence's time is already a fixed, past fact, not a future prediction. */
export function formatRingingOccurrenceTime(occurrence: ActiveOccurrence, timeZone: string, hourFormat: HourFormat): string {
  return formatZoneTime(occurrence.occurrenceInstant, timeZone, hourFormat);
}

/**
 * The text for the surface's assertive live-region announcement —
 * computed only at the moments an announcement is actually warranted
 * (first activation, or the active count increasing), never on every
 * render/reconciliation tick; that gating is the caller's job, this
 * function only decides *what the words are* for whatever occurrences it's
 * given. A single occurrence reads its time and (if present) label; more
 * than one collapses to a plain count, matching the visible heading, to
 * stay concise rather than reading out every active alarm's details.
 */
export function formatRingingAnnouncement(occurrences: readonly ActiveOccurrence[], timeZone: string, hourFormat: HourFormat): string {
  if (occurrences.length === 0) return "";
  if (occurrences.length > 1) return `${occurrences.length} alarms ringing.`;
  const [only] = occurrences;
  const time = formatRingingOccurrenceTime(only, timeZone, hourFormat);
  return only.label ? `Alarm ringing, ${time}, ${only.label}.` : `Alarm ringing, ${time}.`;
}

/** The DOM id a row's Dismiss button uses — shared between the component that renders it and the focus-management logic that looks it up after a sibling is removed, so the two can never drift apart. */
export function ringingDismissButtonId(occurrenceKey: string): string {
  return `alarm-ringing-dismiss-${occurrenceKey}`;
}

/**
 * Splits an already-formatted time string (`formatRingingOccurrenceTime`'s
 * own output — never re-derived here) into its numeral portion and a
 * trailing "AM"/"PM" period, purely so the surface can style the period
 * slightly smaller next to a bold hero numeral (Phase 7C2.3A visual
 * refinement). A 24-hour string like "09:00" has no period and passes
 * through with `period: null`. This is presentation splitting of an
 * already-correct value, not a second time-formatting implementation —
 * nothing here resolves a date, timezone, or locale.
 */
export function splitRingingTime(formatted: string): { time: string; period: string | null } {
  const match = /^(.*\S)\s+(AM|PM)$/i.exec(formatted);
  if (!match) return { time: formatted, period: null };
  return { time: match[1], period: match[2].toUpperCase() };
}
