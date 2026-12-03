/**
 * Pure domain operations for the World Clock's saved-location list — same
 * discipline as src/lib/timing/*: every function is `(locations, ...) ->
 * result`, nothing reads global state (no `crypto.randomUUID()`,
 * `localStorage`, or the current time internally), so every result is
 * deterministically testable. This keeps the future React hook thin: it
 * owns state and id generation, everything else is one of these pure
 * functions. No UI/hook is built in this phase.
 *
 * Saved locations ARE the user's favourites — there is deliberately no
 * separate "favourite" concept, notes, labels, coordinates, or accounts.
 */

import { findCityEntry, type CityEntry } from "./city-directory";

export type SavedLocation = {
  /** Unique per saved instance (caller-supplied, e.g. crypto.randomUUID() — never generated inside a pure function). */
  id: string;
  /** The directory city's stable identity (see cityEntryId) — used for duplicate detection, since display names alone are not unique (e.g. two different "Cambridge"s). */
  cityId: string;
  city: string;
  country: string;
  timeZone: string;
};

export const MAX_SAVED_LOCATIONS = 12;

export type AddLocationResult =
  | { ok: true; locations: SavedLocation[] }
  | { ok: false; reason: "duplicate" | "limit-reached" };

export function createSavedLocation(entry: CityEntry, id: string): SavedLocation {
  return { id, cityId: entry.id, city: entry.city, country: entry.country, timeZone: entry.timeZone };
}

export function isDuplicateLocation(locations: readonly SavedLocation[], entry: CityEntry): boolean {
  return locations.some((location) => location.cityId === entry.id);
}

/** Refuses a duplicate directory city or a list already at MAX_SAVED_LOCATIONS — never silently evicts an existing location to make room. */
export function addLocation(locations: readonly SavedLocation[], entry: CityEntry, newId: string): AddLocationResult {
  if (isDuplicateLocation(locations, entry)) return { ok: false, reason: "duplicate" };
  if (locations.length >= MAX_SAVED_LOCATIONS) return { ok: false, reason: "limit-reached" };
  return { ok: true, locations: [...locations, createSavedLocation(entry, newId)] };
}

export function removeLocation(locations: readonly SavedLocation[], id: string): SavedLocation[] {
  return locations.filter((location) => location.id !== id);
}

function swap(locations: readonly SavedLocation[], i: number, j: number): SavedLocation[] {
  const next = [...locations];
  const a = next[i];
  const b = next[j];
  next[i] = b;
  next[j] = a;
  return next;
}

/** No-op if the location is already first, or isn't found. */
export function moveLocationUp(locations: readonly SavedLocation[], id: string): SavedLocation[] {
  const index = locations.findIndex((location) => location.id === id);
  if (index <= 0) return [...locations];
  return swap(locations, index, index - 1);
}

/** No-op if the location is already last, or isn't found. */
export function moveLocationDown(locations: readonly SavedLocation[], id: string): SavedLocation[] {
  const index = locations.findIndex((location) => location.id === id);
  if (index === -1 || index === locations.length - 1) return [...locations];
  return swap(locations, index, index + 1);
}

/**
 * Moves a location to `toIndex` in the resulting list (drag-and-drop
 * reordering). `toIndex` is clamped to the list; a missing id or an
 * unchanged position returns an unchanged copy, like the moves above.
 */
export function moveLocationTo(locations: readonly SavedLocation[], id: string, toIndex: number): SavedLocation[] {
  const from = locations.findIndex((location) => location.id === id);
  if (from === -1 || !Number.isFinite(toIndex)) return [...locations];
  const to = Math.min(locations.length - 1, Math.max(0, Math.trunc(toIndex)));
  if (to === from) return [...locations];
  const next = [...locations];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

// --- First-visit example locations -------------------------------------

/**
 * The approved first-visit example set. Deliberately just city/country
 * references (resolved against the live directory), not a separate
 * hardcoded plan — so the resolver below stays correct if the directory's
 * exact entries ever change, and stays generic if the example set itself
 * changes later (see the brief: "the resolver should remain generic if
 * the example set changes later").
 */
const EXAMPLE_CITIES: ReadonlyArray<{ city: string; country: string }> = [
  { city: "New York", country: "United States" },
  { city: "Dubai", country: "United Arab Emirates" },
  { city: "Tokyo", country: "Japan" },
];

/**
 * Resolves the first-visit example locations, excluding any example whose
 * IANA zone matches the user's detected Local zone — e.g. a London-based
 * visitor should not see an explicit "London" card duplicating what
 * "Local" already shows. `idFactory` supplies each new location's id (the
 * hook will pass a real id generator; tests pass a deterministic one).
 */
export function resolveExampleLocations(localTimeZone: string, idFactory: () => string): SavedLocation[] {
  const entries = EXAMPLE_CITIES.map(({ city, country }) => findCityEntry(city, country)).filter(
    (entry): entry is CityEntry => entry !== undefined && entry.timeZone !== localTimeZone,
  );
  return entries.map((entry) => createSavedLocation(entry, idFactory()));
}

// --- Persistence ---------------------------------------------------------

type StoredSavedLocation = { id: string; cityId: string; city: string; country: string; timeZone: string };

function isValidStoredLocation(value: unknown): value is StoredSavedLocation {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    typeof candidate.cityId === "string" &&
    candidate.cityId.length > 0 &&
    typeof candidate.city === "string" &&
    candidate.city.length > 0 &&
    typeof candidate.country === "string" &&
    candidate.country.length > 0 &&
    typeof candidate.timeZone === "string" &&
    candidate.timeZone.length > 0
  );
}

/**
 * Parses a persisted locations list defensively: malformed JSON, a
 * non-array value, or individual entries missing required fields all fall
 * back safely rather than crashing or half-applying. Duplicate cities (by
 * `cityId`) and any overflow past MAX_SAVED_LOCATIONS are both silently
 * trimmed — first occurrence wins — since storage could in principle have
 * been edited by hand or written by a future version with different
 * limits; this never throws and never returns more than the current
 * limit allows.
 */
export function resolveStoredLocations(raw: string | null): SavedLocation[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const result: SavedLocation[] = [];
  const seenCityIds = new Set<string>();
  for (const item of parsed) {
    if (result.length >= MAX_SAVED_LOCATIONS) break;
    if (!isValidStoredLocation(item)) continue;
    if (seenCityIds.has(item.cityId)) continue;
    seenCityIds.add(item.cityId);
    result.push({ id: item.id, cityId: item.cityId, city: item.city, country: item.country, timeZone: item.timeZone });
  }
  return result;
}

export function serializeLocations(locations: readonly SavedLocation[]): string {
  return JSON.stringify(locations);
}

/**
 * Resolves the locations a first render should start from, distinguishing
 * "nothing has ever been stored" (`raw === null` — a genuine first visit,
 * so the example locations are seeded) from "a value is stored" (respected
 * exactly as-is, including a deliberately empty `"[]"` from a user who
 * removed every saved location — that must stay empty, never silently
 * re-seeded). This distinction has to happen here, before
 * `resolveStoredLocations` runs: that function alone cannot tell "no
 * preference" and "an intentionally empty preference" apart, since both
 * legitimately resolve to `[]`.
 */
export function resolveInitialLocations(
  raw: string | null,
  localTimeZone: string,
  idFactory: () => string,
): SavedLocation[] {
  if (raw === null) return resolveExampleLocations(localTimeZone, idFactory);
  return resolveStoredLocations(raw);
}
