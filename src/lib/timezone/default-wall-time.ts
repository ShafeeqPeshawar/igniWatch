/**
 * Pure helpers for the Time Zone Converter's default date/time — "today
 * in the source zone" and "now, rounded up to the next 5-minute
 * boundary, in the source zone," including correct midnight rollover.
 * Framework-independent and deterministic (a literal `now` timestamp is
 * always supplied by the caller, never read internally), same discipline
 * as the rest of `lib/timezone`.
 */

import { currentWallTimeParts, type WallTimeParts } from "./wall-time";

export type CalendarDate = { year: number; month: number; day: number };

/** The zone's own calendar date at `now` — deliberately not the browser's UTC date, which can be a different calendar day from the zone's. */
export function calendarDateInZone(timeZone: string, now: number): CalendarDate {
  const parts = currentWallTimeParts(timeZone, now);
  return { year: parts.year, month: parts.month, day: parts.day };
}

/**
 * Calendar-day arithmetic, not "+/- 24 hours of wall-clock time" — the
 * latter would be wrong whenever a DST transition falls between `date`
 * and the result. `Date.UTC`'s own calendar normalization (month/year
 * rollover, leap years) does the real work; this only ever operates on
 * date fields, never a zone-specific instant.
 */
export function addCalendarDays(date: CalendarDate, days: number): CalendarDate {
  const ms = Date.UTC(date.year, date.month - 1, date.day) + days * 86_400_000;
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

/**
 * Rounds up (never to nearest, never down) to the next 5-minute boundary.
 * `rolledOverToNextDay` is true exactly when rounding pushed past
 * midnight (e.g. 23:58 -> 00:00) — callers must advance the associated
 * calendar date in that case, or the default would represent a time
 * earlier than "now."
 */
export function roundUpToNextFiveMinutes(
  hour: number,
  minute: number,
): { hour: number; minute: number; rolledOverToNextDay: boolean } {
  const totalMinutes = hour * 60 + minute;
  const rounded = Math.ceil(totalMinutes / 5) * 5;
  if (rounded >= 24 * 60) {
    return { hour: 0, minute: 0, rolledOverToNextDay: true };
  }
  return { hour: Math.floor(rounded / 60), minute: rounded % 60, rolledOverToNextDay: false };
}

/** The complete default wall time for a fresh converter session: current time in `timeZone`, rounded up to the next 5-minute boundary, with the calendar date advanced if that rounding crossed midnight. */
export function defaultWallTime(timeZone: string, now: number): WallTimeParts {
  const current = currentWallTimeParts(timeZone, now);
  const rounded = roundUpToNextFiveMinutes(current.hour, current.minute);
  const date = rounded.rolledOverToNextDay
    ? addCalendarDays({ year: current.year, month: current.month, day: current.day }, 1)
    : { year: current.year, month: current.month, day: current.day };
  return { year: date.year, month: date.month, day: date.day, hour: rounded.hour, minute: rounded.minute };
}
