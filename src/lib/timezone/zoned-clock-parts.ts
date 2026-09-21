/**
 * Pure instant + IANA timezone -> numeric civil-time-of-day extraction,
 * for analog clock geometry (see lib/timing/clock-hands.ts, Phase 6B/6D).
 *
 * Deliberately not built on timezone-format.ts's private `partsFor`
 * helper, and `partsFor` was not exported to make this possible (see
 * docs/ARCHITECTURE.md, Phase 6D2, for the full reasoning): `partsFor`
 * returns string parts in a `Map<string, string>`, shaped for its three
 * existing callers' different DISPLAY-formatting needs; this module wants
 * a fixed set of numeric fields for a genuinely different consumer (SVG
 * hand-angle geometry, not text). Coupling a numeric-geometry module to a
 * string-formatting module's internal representation for the sake of
 * saving a few lines of straightforward `Intl` extraction was judged the
 * wrong trade — this file's own extraction is small, self-contained, and
 * returns numbers directly.
 */

export type ZonedClockParts = {
  /** 0-23 */
  hour: number;
  /** 0-59 */
  minute: number;
  /** 0-59 */
  second: number;
  /** 0-999 */
  millisecond: number;
};

// Reused across repeated calls for the same zone. This function is
// designed to eventually be called at animation-frame frequency (Phase
// 6D3's analog clock), and the app's realistic timezone set is small and
// bounded (the curated city directory a user's Local zone or saved
// locations come from), so a simple, never-evicted, per-zone formatter
// cache is safe here without needing any eviction policy.
const formatterCache = new Map<string, Intl.DateTimeFormat>();

function getFormatter(timeZone: string): Intl.DateTimeFormat {
  let formatter = formatterCache.get(timeZone);
  if (!formatter) {
    // hourCycle: "h23" is explicit, not left to locale/environment
    // default, specifically so midnight always reads as hour 0 — never
    // 24 — matching the same choice getTimeZoneOffsetMinutes already
    // makes for the same reason (see timezone-format.ts).
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatterCache.set(timeZone, formatter);
  }
  return formatter;
}

/**
 * The civil time-of-day of `instantMs` (an absolute epoch-millisecond
 * value) in `timeZone` (an explicit IANA identifier — never the runtime's
 * own local timezone; never `Date.getHours()`/`getMinutes()`/
 * `getSeconds()`, which read the runtime's own local timezone regardless
 * of what's requested here).
 *
 * Every instant maps to exactly one civil time in a given zone — this is
 * the inverse problem from the Time Zone Converter's `resolveWallTime`
 * (an arbitrary wall-clock *reading* that may be ambiguous or
 * nonexistent). There is no result-type branching here, and none of that
 * machinery is reused, because none of it applies: a known instant is
 * never ambiguous or nonexistent in the zone it's being read in.
 *
 * Milliseconds are not a civil-time-zone concept — they belong to the
 * instant itself, unaffected by timezone — so they're taken directly
 * from `instantMs % 1000`, normalized into 0-999 rather than assuming
 * `%` is always positive (it isn't, for a negative operand).
 *
 * An invalid `timeZone` or a non-finite `instantMs` is not caught or
 * validated here — both propagate as the `RangeError` `Intl` itself
 * throws, matching every function in timezone-format.ts: validation
 * happens at the boundary (the curated city directory, or
 * `resolveLocalTimeZone`'s own safe fallback), not redundantly inside
 * every downstream function that consumes an already-trusted zone.
 */
export function getZonedClockParts(instantMs: number, timeZone: string): ZonedClockParts {
  const parts = getFormatter(timeZone).formatToParts(new Date(instantMs));
  const lookup = new Map(parts.map((part) => [part.type, part.value]));

  const millisecond = ((instantMs % 1000) + 1000) % 1000;

  return {
    hour: Number(lookup.get("hour")),
    minute: Number(lookup.get("minute")),
    second: Number(lookup.get("second")),
    millisecond,
  };
}
