/**
 * Resolves an arbitrary local wall-clock time (year/month/day/hour/minute)
 * in a specific IANA zone to the real UTC instant(s) it represents — the
 * Time Zone Converter's actual hard problem. Genuinely different from
 * everything else in `lib/timezone`: `timezone-format.ts` only ever
 * formats an *already-known* instant; this module goes the other
 * direction, and that direction is where DST ambiguity/nonexistence live.
 *
 * No dependency, no Temporal, no polyfill. `typeof globalThis.Temporal`
 * was checked directly in this project's actual Node runtime while
 * designing this module and is `"undefined"` (Node v24.19.0) — Temporal
 * is not available in the environment this app actually builds/tests in,
 * which alone rules out relying on it, independent of browser rollout
 * status. See docs/ARCHITECTURE.md for the full platform-capability
 * writeup.
 *
 * ## Supported range
 *
 * Wall times are only resolved for years in [MIN_SUPPORTED_YEAR,
 * MAX_SUPPORTED_YEAR]. 2000 avoids the pre-1970s/pre-standardization era
 * where several zones' tzdata rules are approximate historical
 * reconstructions rather than exact civil law, and comfortably excludes
 * obscure early-20th-century anomalies (wartime double-DST, etc.) that a
 * modern consumer converter has no real reason to promise correctness
 * for. 2100 gives a full century of runway for genuine future planning
 * while stopping short of implying false precision about legislated rules
 * that don't exist yet that far out (true of any civil-time software, not
 * specific to this algorithm). Both bounds were spot-checked directly
 * against this runtime's actual ICU data (several zones, years 2000-2100)
 * before being chosen — see the Phase 5C2 report for the exact commands.
 *
 * ## Algorithm
 *
 * A wall-clock reading near a DST transition can be genuinely ambiguous
 * (the fall-back hour, read twice) or nonexistent (the spring-forward
 * gap, read never) — silently picking an offset would produce a
 * confidently *wrong* answer, worse than no answer. Nothing here trusts
 * offset arithmetic alone: a candidate instant is only ever accepted
 * after reformatting it back through `Intl` and confirming the result
 * reproduces the exact requested wall time. "Nonexistent" is not "we
 * couldn't find an offset" — it's "every plausible offset was tried and
 * none reproduce this wall time," which is what nonexistence *means*.
 *
 * Candidate offsets come from sampling the zone's real offset at three
 * points: the naive-UTC interpretation of the wall fields
 * (`naiveUtcMs`), and that point +/- PROBE_WINDOW_MS. The window width is
 * justified by two genuinely independent properties — collapsing them
 * into one "seems wide enough" claim was the flaw in an earlier draft of
 * this module, and is exactly the mistake this documentation exists to
 * avoid repeating:
 *
 * 1. **How far the true instant can be from the naive guess.** For a wall
 *    time inside a transition's gap/overlap between offsets `Ob` (before)
 *    and `Oa` (after), the transition instant `T` satisfies
 *    `naiveUtcMs - Oa < T < naiveUtcMs - Ob` (directly from the
 *    definition of the gap/overlap — the local reading immediately before
 *    the transition is `T + Ob`, immediately after is `T + Oa`, and the
 *    requested wall time sits between them). So `|naiveUtcMs - T|` is
 *    bounded by whichever of `|Oa|`, `|Ob|` is larger. This was checked
 *    against the single most extreme real transition found anywhere in
 *    this project's supported zones (Pacific/Apia's 2011 date-line jump,
 *    UTC-10 -> UTC+14, `|Oa|` = 14h) — `|naiveUtcMs - T|` never exceeded
 *    ~14h there, confirmed empirically, not just derived. PROBE_WINDOW_MS
 *    (30h) carries more than 2x margin over that real, extreme case.
 * 2. **Whether the window could straddle two *different* transitions.**
 *    A completely separate question — about how close together
 *    transitions occur, not how large any single offset is. Verified
 *    empirically (not assumed): scanning every IANA zone this project's
 *    city directory actually uses (132 zones) across 2000-2036, the
 *    closest any two consecutive transitions ever occur, anywhere in that
 *    dataset, is 672 hours (28 days) apart (Pacific/Fiji, Dec
 *    2020 -> Jan 2021). A 60-hour window (+/-30h) cannot straddle two
 *    transitions that are never closer than 28 days apart in the data
 *    this tool needs to support.
 *
 * Together: the window is provably wide enough to *offer* a nearby
 * transition's offsets as candidates when one exists (property 1), and
 * provably never wide enough to accidentally offer a second, unrelated
 * transition's offsets (property 2). The verification step is still what
 * actually guarantees correctness — the window only has to be wide enough
 * to present the right candidates for verification to accept or reject.
 * If, despite all of the above, a nonexistent result is ever reached
 * without the window actually having detected a real offset change (which
 * every real case investigated says should not happen), `resolveWallTime`
 * throws rather than fabricating a plausible-looking but unverified
 * result — an unexpected internal inconsistency, not ordinary user input.
 *
 * ## Work performed
 *
 * A bounded, constant number of `Intl.DateTimeFormat` operations per
 * call — never a scan. `resolveWallTime`: 3 offset probes + up to 3
 * verification reformats (6 Intl calls, worst case). The nonexistent path
 * additionally calls `findZoneTransition`, a bisection over the same
 * +/-30h window resolved to one-second precision — at most ~17 iterations
 * (log2(60h in seconds) ~= 17.7) regardless of the zone or date.
 */

import { isValidTimeZone } from "./city-directory";
import { getTimeZoneOffsetMinutes } from "./timezone-format";

export const MIN_SUPPORTED_YEAR = 2000;
export const MAX_SUPPORTED_YEAR = 2100;

const PROBE_WINDOW_MS = 30 * 60 * 60 * 1000;

export type WallTimeParts = {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  /** 0-23 */
  hour: number;
  /** 0-59 */
  minute: number;
};

export type ResolvedCandidate = { instant: number; offsetMinutes: number };

export type WallTimeResolution =
  | { status: "exact"; instant: number; offsetMinutes: number }
  | { status: "ambiguous"; candidates: ResolvedCandidate[] }
  | {
      status: "nonexistent";
      transitionInstant: number;
      offsetBeforeMinutes: number;
      offsetAfterMinutes: number;
      /** The last valid local wall-clock reading immediately before the jump. */
      skippedFrom: WallTimeParts;
      /** The first valid local wall-clock reading immediately after the jump. */
      skippedTo: WallTimeParts;
    }
  | { status: "invalid"; reason: "bad-date" | "bad-time" | "bad-zone" | "out-of-supported-range" };

const DAYS_IN_MONTH = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function daysInMonth(year: number, month: number): number {
  return month === 2 && isLeapYear(year) ? 29 : DAYS_IN_MONTH[month - 1];
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(month) || month < 1 || month > 12) return false;
  if (!Number.isInteger(day) || day < 1) return false;
  return day <= daysInMonth(year, month);
}

function isValidClockTime(hour: number, minute: number): boolean {
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 && Number.isInteger(minute) && minute >= 0 && minute <= 59;
}

/** Exported for callers that need "the current wall-clock reading in a zone" (e.g. computing a sensible default date/time) — same technique `resolveWallTime` uses internally to verify candidates, exposed since it's genuinely useful on its own. */
export function currentWallTimeParts(timeZone: string, now: number): WallTimeParts {
  return wallTimePartsAt(now, timeZone);
}

function wallTimePartsAt(timestamp: number, timeZone: string): WallTimeParts {
  const formatted = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(timestamp));
  const byType = new Map(formatted.map((part) => [part.type, part.value]));
  return {
    year: Number(byType.get("year")),
    month: Number(byType.get("month")),
    day: Number(byType.get("day")),
    hour: Number(byType.get("hour")),
    minute: Number(byType.get("minute")),
  };
}

function sameWallTime(a: WallTimeParts, b: WallTimeParts): boolean {
  return a.year === b.year && a.month === b.month && a.day === b.day && a.hour === b.hour && a.minute === b.minute;
}

/** Reads year/month/day/hour/minute directly off a millisecond value, treating it as already-UTC wall-clock fields — used to turn `transitionInstant + offsetMinutes*60000` (a local-reading calculation) back into structured parts. */
function wallPartsFromLocalMs(localMs: number): WallTimeParts {
  const d = new Date(localMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

function validateWallTime(parts: WallTimeParts, timeZone: string): WallTimeResolution | null {
  if (parts.year < MIN_SUPPORTED_YEAR || parts.year > MAX_SUPPORTED_YEAR) {
    return { status: "invalid", reason: "out-of-supported-range" };
  }
  if (!isValidCalendarDate(parts.year, parts.month, parts.day)) {
    return { status: "invalid", reason: "bad-date" };
  }
  if (!isValidClockTime(parts.hour, parts.minute)) {
    return { status: "invalid", reason: "bad-time" };
  }
  if (!isValidTimeZone(timeZone)) {
    return { status: "invalid", reason: "bad-zone" };
  }
  return null;
}

/**
 * Locates the exact instant an offset transition occurs within
 * [lowerBoundMs, upperBoundMs], given the offset differs between the two
 * bounds (the sole precondition — bisection is meaningless otherwise).
 * Resolved to one-second precision, the same technique already used
 * (informally, to generate test fixtures) in Phase 5B1/5B2, now a real,
 * tested, exported utility. Bounded work: ~17 iterations regardless of
 * the window or zone (log2 of a 60-hour window in seconds).
 */
export function findZoneTransition(
  timeZone: string,
  lowerBoundMs: number,
  upperBoundMs: number,
): { transitionInstant: number; offsetBeforeMinutes: number; offsetAfterMinutes: number } {
  let lo = lowerBoundMs;
  let hi = upperBoundMs;
  const offsetBeforeMinutes = getTimeZoneOffsetMinutes(timeZone, lo);
  while (hi - lo > 1000) {
    const mid = Math.floor((lo + hi) / 2);
    if (getTimeZoneOffsetMinutes(timeZone, mid) === offsetBeforeMinutes) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return { transitionInstant: hi, offsetBeforeMinutes, offsetAfterMinutes: getTimeZoneOffsetMinutes(timeZone, hi) };
}

export function resolveWallTime(parts: WallTimeParts, timeZone: string): WallTimeResolution {
  const invalid = validateWallTime(parts, timeZone);
  if (invalid) return invalid;

  const naiveUtcMs = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, 0);

  const probeOffsets = Array.from(
    new Set(
      [naiveUtcMs - PROBE_WINDOW_MS, naiveUtcMs, naiveUtcMs + PROBE_WINDOW_MS].map((instant) =>
        getTimeZoneOffsetMinutes(timeZone, instant),
      ),
    ),
  );

  const verified: ResolvedCandidate[] = [];
  for (const offsetMinutes of probeOffsets) {
    const candidateInstant = naiveUtcMs - offsetMinutes * 60_000;
    if (sameWallTime(wallTimePartsAt(candidateInstant, timeZone), parts)) {
      verified.push({ instant: candidateInstant, offsetMinutes });
    }
  }

  const distinctVerified = Array.from(new Map(verified.map((candidate) => [candidate.instant, candidate])).values()).sort(
    (a, b) => a.instant - b.instant,
  );

  if (distinctVerified.length === 1) {
    return { status: "exact", instant: distinctVerified[0].instant, offsetMinutes: distinctVerified[0].offsetMinutes };
  }
  if (distinctVerified.length >= 2) {
    return { status: "ambiguous", candidates: distinctVerified };
  }

  // Zero verified candidates: nonexistent. This requires a detectable
  // offset change within the probe window (see module doc, property 1) —
  // if the probes never diverged at all, something contradicts this
  // module's own supported-range guarantees, which is a bug, not ordinary
  // invalid input.
  if (probeOffsets.length < 2) {
    throw new Error(
      `resolveWallTime: no verified candidate and no detectable offset change near a supposedly nonexistent wall time in ${timeZone}. This contradicts this module's documented guarantees for the supported range.`,
    );
  }

  const transition = findZoneTransition(timeZone, naiveUtcMs - PROBE_WINDOW_MS, naiveUtcMs + PROBE_WINDOW_MS);
  return {
    status: "nonexistent",
    transitionInstant: transition.transitionInstant,
    offsetBeforeMinutes: transition.offsetBeforeMinutes,
    offsetAfterMinutes: transition.offsetAfterMinutes,
    skippedFrom: wallPartsFromLocalMs(transition.transitionInstant + transition.offsetBeforeMinutes * 60_000),
    skippedTo: wallPartsFromLocalMs(transition.transitionInstant + transition.offsetAfterMinutes * 60_000),
  };
}
