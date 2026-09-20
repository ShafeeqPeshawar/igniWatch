/**
 * The user's current IANA time zone, read from the browser/OS via
 * `Intl.DateTimeFormat().resolvedOptions().timeZone` — never geolocation,
 * never IP lookup (see docs/SECURITY.md). This is a standard, permission-
 * free API already readable by any website; it reveals nothing beyond what
 * every page already has access to.
 *
 * Deliberately not persisted anywhere (see saved-location.ts / the future
 * use-world-clock hook): if the OS/browser zone changes — the device
 * travels, the user changes their system setting — this must reflect the
 * new value on the very next read, not a stale value from a previous
 * visit. Callers should call this fresh each time "Local" needs to be
 * known, not cache it themselves beyond one render.
 */

const FALLBACK_TIME_ZONE = "UTC";

export function resolveLocalTimeZone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return typeof zone === "string" && zone.trim().length > 0 ? zone : FALLBACK_TIME_ZONE;
  } catch {
    return FALLBACK_TIME_ZONE;
  }
}
