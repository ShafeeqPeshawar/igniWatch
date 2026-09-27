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
