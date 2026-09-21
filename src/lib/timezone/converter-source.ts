/**
 * The Time Zone Converter's FROM selection: either "Local" (a sentinel —
 * never a resolved/cached zone string, see below) or a specific directory
 * city. Deliberately its own tiny module rather than folded into
 * `converter-target.ts` — a single source and a list of targets are
 * different shapes with different rules, and forcing them into one file
 * would blur that.
 */

import { findCityEntryById, type CityEntry } from "./city-directory";

export type ConverterSource = { kind: "local" } | { kind: "city"; cityId: string; city: string; country: string; timeZone: string };

export const LOCAL_SOURCE: ConverterSource = { kind: "local" };

export function createCitySource(entry: CityEntry): ConverterSource {
  return { kind: "city", cityId: entry.id, city: entry.city, country: entry.country, timeZone: entry.timeZone };
}

type StoredConverterSource = { kind: "local" } | { kind: "city"; cityId: string };

function isValidStoredSource(value: unknown): value is StoredConverterSource {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.kind === "local") return true;
  return candidate.kind === "city" && typeof candidate.cityId === "string" && candidate.cityId.length > 0;
}

/**
 * Malformed JSON, an unrecognized shape, or a stale `cityId` that no
 * longer resolves against the live directory all fall back to Local —
 * never left half-resolved. Local is deliberately never itself persisted
 * as a resolved zone string: it must keep meaning "whatever the browser's
 * current IANA zone is when used," not a snapshot from whenever it was
 * last saved (see docs/ARCHITECTURE.md, World Clock foundation, for the
 * same rule applied to `resolve-local-timezone.ts`).
 */
export function resolveStoredSource(raw: string | null): ConverterSource {
  if (raw === null) return LOCAL_SOURCE;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return LOCAL_SOURCE;
  }
  if (!isValidStoredSource(parsed)) return LOCAL_SOURCE;
  if (parsed.kind === "local") return LOCAL_SOURCE;
  const entry = findCityEntryById(parsed.cityId);
  if (!entry) return LOCAL_SOURCE;
  return createCitySource(entry);
}

export function serializeSource(source: ConverterSource): string {
  if (source.kind === "local") return JSON.stringify({ kind: "local" });
  return JSON.stringify({ kind: "city", cityId: source.cityId });
}
