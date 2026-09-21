/**
 * Pure domain operations for the Time Zone Converter's TO target list —
 * deliberately separate from World Clock's `saved-location.ts`, not a
 * reuse of it, even though the shapes look similar. The semantics differ:
 * a converter target is an ephemeral answer to one conversion question,
 * capped at a smaller number appropriate for a scannable result set, with
 * no "first-visit example" concept — World Clock's ambient-list framing
 * doesn't apply here. See docs/ARCHITECTURE.md.
 *
 * Same discipline as every other domain module in this codebase: pure
 * `(targets, ...) -> result` functions, no id generation, no storage
 * access, no React.
 */

import { findCityEntry, type CityEntry } from "./city-directory";

export type ConverterTarget = {
  /** Unique per saved instance (caller-supplied, e.g. crypto.randomUUID()). */
  id: string;
  /** The directory city's stable identity — used for duplicate detection. */
  cityId: string;
  city: string;
  country: string;
  timeZone: string;
};

/**
 * Smaller than World Clock's 12: a conversion result set is meant to be
 * scanned in one glance for a specific task (e.g. "what time is my call
 * in these offices"), not browsed as an ambient personal collection.
 */
export const MAX_CONVERTER_TARGETS = 5;

export type AddTargetResult =
  | { ok: true; targets: ConverterTarget[] }
  | { ok: false; reason: "duplicate" | "limit-reached" };

export function createConverterTarget(entry: CityEntry, id: string): ConverterTarget {
  return { id, cityId: entry.id, city: entry.city, country: entry.country, timeZone: entry.timeZone };
}

export function isDuplicateTarget(targets: readonly ConverterTarget[], entry: CityEntry): boolean {
  return targets.some((target) => target.cityId === entry.id);
}

/** Refuses a duplicate directory city or a list already at MAX_CONVERTER_TARGETS — never silently evicts an existing target to make room. */
export function addTarget(targets: readonly ConverterTarget[], entry: CityEntry, newId: string): AddTargetResult {
  if (isDuplicateTarget(targets, entry)) return { ok: false, reason: "duplicate" };
  if (targets.length >= MAX_CONVERTER_TARGETS) return { ok: false, reason: "limit-reached" };
  return { ok: true, targets: [...targets, createConverterTarget(entry, newId)] };
}

export function removeTarget(targets: readonly ConverterTarget[], id: string): ConverterTarget[] {
  return targets.filter((target) => target.id !== id);
}

function swap(targets: readonly ConverterTarget[], i: number, j: number): ConverterTarget[] {
  const next = [...targets];
  const a = next[i];
  const b = next[j];
  next[i] = b;
  next[j] = a;
  return next;
}

/** No-op if the target is already first, or isn't found. */
export function moveTargetUp(targets: readonly ConverterTarget[], id: string): ConverterTarget[] {
  const index = targets.findIndex((target) => target.id === id);
  if (index <= 0) return [...targets];
  return swap(targets, index, index - 1);
}

/** No-op if the target is already last, or isn't found. */
export function moveTargetDown(targets: readonly ConverterTarget[], id: string): ConverterTarget[] {
  const index = targets.findIndex((target) => target.id === id);
  if (index === -1 || index === targets.length - 1) return [...targets];
  return swap(targets, index, index + 1);
}

type StoredConverterTarget = { id: string; cityId: string; city: string; country: string; timeZone: string };

function isValidStoredTarget(value: unknown): value is StoredConverterTarget {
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
 * Parses a persisted target list defensively: malformed JSON, a
 * non-array value, or individual entries missing required fields all
 * fall back safely. Duplicate cities (by `cityId`) and any overflow past
 * MAX_CONVERTER_TARGETS are silently trimmed — first occurrence wins —
 * never throws.
 */
export function resolveStoredTargets(raw: string | null): ConverterTarget[] {
  if (raw === null) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const result: ConverterTarget[] = [];
  const seenCityIds = new Set<string>();
  for (const item of parsed) {
    if (result.length >= MAX_CONVERTER_TARGETS) break;
    if (!isValidStoredTarget(item)) continue;
    if (seenCityIds.has(item.cityId)) continue;
    seenCityIds.add(item.cityId);
    result.push({ id: item.id, cityId: item.cityId, city: item.city, country: item.country, timeZone: item.timeZone });
  }
  return result;
}

export function serializeTargets(targets: readonly ConverterTarget[]): string {
  return JSON.stringify(targets);
}

// --- First-visit example targets ----------------------------------------

/**
 * The approved first-visit example set — the same three cities World
 * Clock seeds, for the same reason (genuinely useful, globally
 * recognizable defaults), resolved against the live directory so this
 * stays correct if the directory's exact entries ever change.
 */
const EXAMPLE_CITIES: ReadonlyArray<{ city: string; country: string }> = [
  { city: "New York", country: "United States" },
  { city: "Dubai", country: "United Arab Emirates" },
  { city: "Tokyo", country: "Japan" },
];

/**
 * Resolves the first-visit example targets, excluding any example whose
 * IANA zone matches the *source's* zone — a source-is-Tokyo visitor
 * shouldn't see "Tokyo" offered back as a target converting to itself.
 * Generic by construction: takes the source's zone directly rather than
 * assuming it's Local, so it stays correct regardless of what the source
 * happens to be at first-visit time.
 */
export function resolveExampleTargets(sourceTimeZone: string, idFactory: () => string): ConverterTarget[] {
  const entries = EXAMPLE_CITIES.map(({ city, country }) => findCityEntry(city, country)).filter(
    (entry): entry is CityEntry => entry !== undefined && entry.timeZone !== sourceTimeZone,
  );
  return entries.map((entry) => createConverterTarget(entry, idFactory()));
}

/**
 * Resolves the targets a first render should start from, distinguishing
 * "nothing has ever been stored" (`raw === null` — a genuine first visit,
 * so the example targets are seeded) from "a value is stored" (respected
 * exactly as-is, including a deliberately empty `"[]"` from a user who
 * removed every target — that must stay empty, never silently
 * re-seeded). Mirrors `resolveInitialLocations` in saved-location.ts.
 */
export function resolveInitialTargets(
  raw: string | null,
  sourceTimeZone: string,
  idFactory: () => string,
): ConverterTarget[] {
  if (raw === null) return resolveExampleTargets(sourceTimeZone, idFactory);
  return resolveStoredTargets(raw);
}
