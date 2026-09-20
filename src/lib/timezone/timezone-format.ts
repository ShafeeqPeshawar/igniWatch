/**
 * Pure, framework-independent time-zone formatting utilities — same
 * discipline as src/lib/timing/*: every function takes a timestamp/zone
 * explicitly rather than reading `Date.now()` or the browser's zone
 * internally, so every result is deterministically testable with literal
 * timestamps and explicit IANA zone strings.
 *
 * Everything here is built on `Intl.DateTimeFormat` / `formatToParts` —
 * DST, historical offset changes, and civil-time rules are always the
 * platform's ICU data, never hand-rolled. See docs/ARCHITECTURE.md.
 */

export type HourFormat = "12" | "24";
export type DayRelationship = "yesterday" | "today" | "tomorrow" | "other";

function partsFor(timestamp: number, timeZone: string, options: Intl.DateTimeFormatOptions): Map<string, string> {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, ...options }).formatToParts(new Date(timestamp));
  return new Map(parts.map((part) => [part.type, part.value]));
}

/**
 * The zone's UTC offset in minutes at this specific instant — computed by
 * reading the zone's own wall-clock civil time and comparing it against
 * the same instant interpreted as UTC. This is what makes it automatically
 * DST-correct (the wall-clock reading itself already reflects whatever
 * rule applies on this date) without ever consulting a DST rule directly.
 */
export function getTimeZoneOffsetMinutes(timeZone: string, timestamp: number): number {
  const parts = partsFor(timestamp, timeZone, {
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const asUtc = Date.UTC(
    Number(parts.get("year")),
    Number(parts.get("month")) - 1,
    Number(parts.get("day")),
    Number(parts.get("hour")),
    Number(parts.get("minute")),
    Number(parts.get("second")),
  );
  return Math.round((asUtc - timestamp) / 60_000);
}

function pad2(value: number): string {
  return value.toString().padStart(2, "0");
}

/** "UTC", "UTC+5", "UTC+5:30", "UTC-8" — always available, unlike a named abbreviation (see getZoneAbbreviation). */
export function formatUtcOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return "UTC";
  const sign = offsetMinutes < 0 ? "-" : "+";
  const absMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;
  return minutes === 0 ? `UTC${sign}${hours}` : `UTC${sign}${hours}:${pad2(minutes)}`;
}

/** "2:32 PM" (12-hour) or "14:32" (24-hour); pass `withSeconds` for a hero-clock reading. */
export function formatZoneTime(
  timestamp: number,
  timeZone: string,
  hourFormat: HourFormat,
  withSeconds = false,
): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: hourFormat === "12",
    hour: "numeric",
    minute: "2-digit",
    ...(withSeconds ? { second: "2-digit" as const } : {}),
  }).format(new Date(timestamp));
}

/** "Saturday, 20 September 2026". */
export function formatZoneDate(timestamp: number, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(timestamp));
}

/**
 * A named abbreviation ("PKT", "EST", "BST") only when the runtime
 * genuinely provides one. Many zones (much of South Asia and the Gulf,
 * for example) only have a numeric "GMT+5"-style name in most ICU data —
 * that is not treated as a real abbreviation and this returns `undefined`
 * instead, so callers never display a fabricated or misleading short
 * name. See docs/ARCHITECTURE.md — the UTC offset above is always the
 * reliable value; this is supplementary only.
 */
export function getZoneAbbreviation(timestamp: number, timeZone: string): string | undefined {
  try {
    const parts = partsFor(timestamp, timeZone, { timeZoneName: "short", hour: "numeric" });
    const name = parts.get("timeZoneName");
    if (!name) return undefined;
    // Bare "GMT" (London/Reykjavik-style zones in winter) is a genuine,
    // meaningful abbreviation and is kept. "GMT+5"/"GMT-8"/"+05:00"-style
    // values are the numeric-offset fallback ICU uses when it has no real
    // abbreviation for a zone (common across South Asia and the Gulf) —
    // those are filtered out, since the UTC offset above already covers
    // that information reliably.
    if (/^GMT[+-]/.test(name) || /^[+-]\d/.test(name)) return undefined;
    return name;
  } catch {
    return undefined;
  }
}

function calendarDateNumber(timestamp: number, timeZone: string): number {
  const parts = partsFor(timestamp, timeZone, { year: "numeric", month: "2-digit", day: "2-digit" });
  return Date.UTC(Number(parts.get("year")), Number(parts.get("month")) - 1, Number(parts.get("day")));
}

const MS_PER_DAY = 86_400_000;

/**
 * Whether `timeZone`'s calendar date at `timestamp` is Yesterday/Today/
 * Tomorrow *relative to `referenceTimeZone`'s* calendar date at the same
 * instant — never inferred from a raw millisecond/hour delta, which would
 * misreport the relationship for roughly half the world at any given
 * moment (see docs/ARCHITECTURE.md). A difference of more than one
 * calendar day in either direction degrades to "other" rather than being
 * mislabeled.
 */
export function getDayRelationship(timestamp: number, timeZone: string, referenceTimeZone: string): DayRelationship {
  const target = calendarDateNumber(timestamp, timeZone);
  const reference = calendarDateNumber(timestamp, referenceTimeZone);
  const diffDays = Math.round((target - reference) / MS_PER_DAY);
  if (diffDays === -1) return "yesterday";
  if (diffDays === 0) return "today";
  if (diffDays === 1) return "tomorrow";
  return "other";
}

/** `timeZone`'s offset minus `referenceTimeZone`'s offset, at this specific instant — never a fixed city-to-city constant, since DST can change it across the year. */
export function getDifferenceFromReferenceMinutes(
  timestamp: number,
  timeZone: string,
  referenceTimeZone: string,
): number {
  return getTimeZoneOffsetMinutes(timeZone, timestamp) - getTimeZoneOffsetMinutes(referenceTimeZone, timestamp);
}

/** "5h ahead", "5h 30m behind", "Same time" — a human-readable rendering of the numeric difference; the number itself always comes from getDifferenceFromReferenceMinutes, never recomputed here. */
export function formatDifferenceLabel(differenceMinutes: number): string {
  if (differenceMinutes === 0) return "Same time";
  const direction = differenceMinutes < 0 ? "behind" : "ahead";
  const absMinutes = Math.abs(differenceMinutes);
  const hours = Math.floor(absMinutes / 60);
  const minutes = absMinutes % 60;
  const magnitude = minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
  return `${magnitude} ${direction}`;
}

/**
 * Follows the browser/OS locale's own hour-cycle preference rather than
 * assuming 12-hour or 24-hour. `hour12` is only reliably present on
 * `resolvedOptions()` once a format actually includes an hour field —
 * requesting one unconditionally is what makes this safe to call with no
 * arguments (verified against the real runtime, not assumed).
 */
export function resolveDefaultHourFormat(): HourFormat {
  try {
    const hour12 = new Intl.DateTimeFormat(undefined, { hour: "numeric" }).resolvedOptions().hour12;
    return hour12 ? "12" : "24";
  } catch {
    return "24";
  }
}

export function resolveStoredHourFormat(raw: string | null): HourFormat {
  return raw === "12" || raw === "24" ? raw : resolveDefaultHourFormat();
}

/**
 * A truthful, readable rendering of a raw IANA identifier for display —
 * "Europe/London" -> "Europe / London", "America/New_York" -> "America /
 * New York". Deliberately does not claim to know a specific city: the
 * browser only ever gives us a *zone*, and a zone covers a whole region
 * (e.g. "Europe/London" is shared by London, Manchester, and the rest of
 * the UK) — see docs/UI-UX.md, Local Clock Hero.
 */
export function humanizeTimeZoneLabel(timeZone: string): string {
  return timeZone
    .split("/")
    .map((segment) => segment.replace(/_/g, " "))
    .join(" / ");
}
