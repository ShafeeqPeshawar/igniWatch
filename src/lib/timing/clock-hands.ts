import { degreesFromFraction } from "./angle";

const HOUR_DIAL_CYCLE_SECONDS = 12 * 60 * 60; // a 12-hour analog dial
const MINUTE_DIAL_CYCLE_SECONDS = 60 * 60;
const SECOND_DIAL_CYCLE_SECONDS = 60;

export type ClockTimeParts = {
  /** 0-23 — only its position on the 12-hour dial matters; see below. */
  hour: number;
  /** 0-59. */
  minute: number;
  /**
   * 0-59. May be fractional (e.g. 30.5) for continuous sub-second
   * precision — see the function doc comment for what that does.
   */
  second: number;
};

export type ClockHandAngles = {
  hourDeg: number;
  minuteDeg: number;
  secondDeg: number;
};

function safePart(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

/**
 * Analog clock hand angles from already-resolved wall-clock parts. This
 * function has no knowledge of time zones or `Date` objects — resolving
 * "what hour/minute/second is it in this zone" stays lib/timezone's job
 * (see docs/ARCHITECTURE.md); this one only turns already-resolved parts
 * into geometry.
 *
 * Deliberately a new type, not a reuse of `WallTimeParts`
 * (lib/timezone/wall-time.ts): that type is minute-precision by design and
 * has no `second` field — a different semantic need, exactly like
 * `converter-target.ts` was deliberately not a reuse of World Clock's
 * `SavedLocation` when the semantics genuinely differed.
 *
 * All three hands are computed from continuous total-seconds-within-cycle
 * values, not three independent per-unit calculations — this is what makes
 * the hour hand progress smoothly through the hour (03:30 sits exactly
 * halfway between 3 and 4, not jumping once per hour) and the minute hand
 * reflect seconds, rather than jumping once per unit.
 *
 * `hour` is accepted as 0-23 (a normal 24-hour wall-clock reading), not
 * pre-reduced to a 12-hour value by the caller: the hour-dial cycle length
 * used below is 12 hours, so `degreesFromFraction`'s own modulo wrapping
 * naturally reduces a 24-hour value onto the 12-hour dial (e.g. hour = 15
 * lands at the same angle as hour = 3) — no separate `% 12` step is
 * needed, and this is deliberate, not an oversight.
 *
 * `second` is accepted as a plain number, not required to be a whole
 * integer: passing a fractional value (e.g. 30.5) propagates smoothly
 * through all three hands, since nothing in this function floors or
 * rounds it. No current caller needs this — an `Intl`-derived wall-clock
 * read always supplies a whole second — but the continuous-progression
 * contract holds for whatever precision a future caller provides.
 *
 * Out-of-range components (e.g. minute = 75) are not rejected or clamped:
 * the underlying total-seconds value simply overflows into the next
 * unit's range, and `degreesFromFraction`'s own modulo wraps the final
 * angle correctly regardless — so no separate range validation is needed
 * for that case. Only a non-finite component (NaN/±Infinity) is guarded,
 * normalized to 0, to avoid propagating NaN into a rendered SVG transform
 * — the same convention `analog-stopwatch.ts` applies to elapsed time.
 */
export function getClockHandAngles(parts: ClockTimeParts): ClockHandAngles {
  const hour = safePart(parts.hour);
  const minute = safePart(parts.minute);
  const second = safePart(parts.second);

  const secondsWithinHourDial = hour * 3600 + minute * 60 + second;
  const secondsWithinMinuteDial = minute * 60 + second;

  return {
    hourDeg: degreesFromFraction(secondsWithinHourDial / HOUR_DIAL_CYCLE_SECONDS),
    minuteDeg: degreesFromFraction(secondsWithinMinuteDial / MINUTE_DIAL_CYCLE_SECONDS),
    secondDeg: degreesFromFraction(second / SECOND_DIAL_CYCLE_SECONDS),
  };
}
