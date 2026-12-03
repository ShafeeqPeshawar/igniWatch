import { describe, expect, it } from "vitest";
import { findCityEntry, type CityEntry } from "./city-directory";
import {
  MAX_SAVED_LOCATIONS,
  addLocation,
  createSavedLocation,
  isDuplicateLocation,
  moveLocationDown,
  moveLocationTo,
  moveLocationUp,
  removeLocation,
  resolveExampleLocations,
  resolveInitialLocations,
  resolveStoredLocations,
  serializeLocations,
  type SavedLocation,
} from "./saved-location";

const NEW_YORK = findCityEntry("New York", "United States")!;
const DUBAI = findCityEntry("Dubai", "United Arab Emirates")!;
const TOKYO = findCityEntry("Tokyo", "Japan")!;
const LONDON = findCityEntry("London", "United Kingdom")!;
const MANCHESTER = findCityEntry("Manchester", "United Kingdom")!;
const PARIS = findCityEntry("Paris", "France")!;

let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `id-${idCounter}`;
}

function loc(entry: CityEntry): SavedLocation {
  return createSavedLocation(entry, nextId());
}

describe("addLocation", () => {
  it("adds a new location to an empty list", () => {
    const result = addLocation([], NEW_YORK, "a");
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.locations).toHaveLength(1);
      expect(result.locations[0].cityId).toBe(NEW_YORK.id);
    }
  });

  it("rejects a duplicate of the same directory city", () => {
    const first = addLocation([], NEW_YORK, "a");
    expect(first.ok).toBe(true);
    const locations = first.ok ? first.locations : [];
    const second = addLocation(locations, NEW_YORK, "b");
    expect(second).toEqual({ ok: false, reason: "duplicate" });
  });

  it("Manchester and London are distinct cities sharing a time zone, not duplicates of each other", () => {
    const first = addLocation([], LONDON, "a");
    const locations = first.ok ? first.locations : [];
    const second = addLocation(locations, MANCHESTER, "b");
    expect(second.ok).toBe(true);
  });

  it("refuses to add past MAX_SAVED_LOCATIONS without evicting anything", () => {
    let locations: SavedLocation[] = [];
    for (let i = 0; i < MAX_SAVED_LOCATIONS; i++) {
      locations = [...locations, { id: `x${i}`, cityId: `city-${i}`, city: `City ${i}`, country: "X", timeZone: "UTC" }];
    }
    expect(locations).toHaveLength(MAX_SAVED_LOCATIONS);
    const result = addLocation(locations, NEW_YORK, "overflow");
    expect(result).toEqual({ ok: false, reason: "limit-reached" });
    // The existing list must be untouched — nothing silently evicted.
    expect(locations).toHaveLength(MAX_SAVED_LOCATIONS);
  });
});

describe("removeLocation", () => {
  it("removes the matching location and leaves others untouched", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    const result = removeLocation([a, b], a.id);
    expect(result).toEqual([b]);
  });

  it("is a no-op for an id that doesn't exist", () => {
    const a = loc(NEW_YORK);
    expect(removeLocation([a], "nonexistent")).toEqual([a]);
  });
});

describe("moveLocationTo", () => {
  it("drags Tokyo above Dubai: Dubai, New York, Tokyo -> Tokyo, Dubai, New York", () => {
    const d = loc(DUBAI);
    const n = loc(NEW_YORK);
    const t = loc(TOKYO);
    expect(moveLocationTo([d, n, t], t.id, 0)).toEqual([t, d, n]);
  });

  it("moves down and up to any position", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    const c = loc(TOKYO);
    const d = loc(LONDON);
    expect(moveLocationTo([a, b, c, d], a.id, 2)).toEqual([b, c, a, d]);
    expect(moveLocationTo([a, b, c, d], a.id, 3)).toEqual([b, c, d, a]);
    expect(moveLocationTo([a, b, c, d], d.id, 1)).toEqual([a, d, b, c]);
  });

  it("matches one step of moveLocationUp / moveLocationDown", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    const c = loc(TOKYO);
    expect(moveLocationTo([a, b, c], b.id, 0)).toEqual(moveLocationUp([a, b, c], b.id));
    expect(moveLocationTo([a, b, c], b.id, 2)).toEqual(moveLocationDown([a, b, c], b.id));
  });

  it("clamps out-of-range targets and ignores unknown ids, unchanged positions and non-finite targets", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    expect(moveLocationTo([a, b], a.id, 99)).toEqual([b, a]);
    expect(moveLocationTo([a, b], b.id, -5)).toEqual([b, a]);
    expect(moveLocationTo([a, b], "nope", 0)).toEqual([a, b]);
    expect(moveLocationTo([a, b], a.id, 0)).toEqual([a, b]);
    expect(moveLocationTo([a, b], a.id, Number.NaN)).toEqual([a, b]);
  });

  it("never mutates the input", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    const input = [a, b];
    moveLocationTo(input, a.id, 1);
    expect(input).toEqual([a, b]);
  });
});

describe("moveLocationUp / moveLocationDown", () => {
  it("moves a middle item up", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    const c = loc(TOKYO);
    expect(moveLocationUp([a, b, c], b.id)).toEqual([b, a, c]);
  });

  it("moves a middle item down", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    const c = loc(TOKYO);
    expect(moveLocationDown([a, b, c], b.id)).toEqual([a, c, b]);
  });

  it("moving the first item up is a safe no-op", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    expect(moveLocationUp([a, b], a.id)).toEqual([a, b]);
  });

  it("moving the last item down is a safe no-op", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    expect(moveLocationDown([a, b], b.id)).toEqual([a, b]);
  });

  it("is a no-op for an id that doesn't exist", () => {
    const a = loc(NEW_YORK);
    const b = loc(DUBAI);
    expect(moveLocationUp([a, b], "nonexistent")).toEqual([a, b]);
    expect(moveLocationDown([a, b], "nonexistent")).toEqual([a, b]);
  });
});

describe("isDuplicateLocation", () => {
  it("detects a duplicate by directory identity, not display string", () => {
    const existing = [loc(NEW_YORK)];
    expect(isDuplicateLocation(existing, NEW_YORK)).toBe(true);
    expect(isDuplicateLocation(existing, DUBAI)).toBe(false);
  });
});

describe("resolveExampleLocations", () => {
  it("resolves the approved New York / Dubai / Tokyo examples when Local doesn't collide", () => {
    const examples = resolveExampleLocations("Europe/Paris", nextId);
    expect(examples.map((e) => e.city).sort()).toEqual(["Dubai", "New York", "Tokyo"]);
  });

  it("excludes an example whose time zone matches Local (e.g. a London-based visitor)", () => {
    // Local = Europe/London. None of the three examples share that zone,
    // so this proves the *mechanism* generically rather than needing a
    // London example to exist in the fixed set.
    const examples = resolveExampleLocations("Asia/Tokyo", nextId);
    expect(examples.some((e) => e.city === "Tokyo")).toBe(false);
    expect(examples.map((e) => e.city).sort()).toEqual(["Dubai", "New York"]);
  });

  it("is generic: filtering is by IANA zone equality, not a hardcoded city name check", () => {
    // Asia/Dubai is Dubai's own zone AND Abu Dhabi's — proving the filter
    // compares zones, not names, in case the example set or directory
    // ever changes to include a same-zone city under a different name.
    const examples = resolveExampleLocations("Asia/Dubai", nextId);
    expect(examples.some((e) => e.timeZone === "Asia/Dubai")).toBe(false);
  });
});

describe("resolveStoredLocations", () => {
  it("returns an empty list when nothing is stored", () => {
    expect(resolveStoredLocations(null)).toEqual([]);
  });

  it("returns an empty list for malformed JSON", () => {
    expect(resolveStoredLocations("{not valid json")).toEqual([]);
  });

  it("returns an empty list when the stored value isn't an array", () => {
    expect(resolveStoredLocations(JSON.stringify({ not: "an array" }))).toEqual([]);
  });

  it("round-trips a valid list via serializeLocations", () => {
    const locations = [loc(NEW_YORK), loc(DUBAI)];
    const raw = serializeLocations(locations);
    expect(resolveStoredLocations(raw)).toEqual(locations);
  });

  it("drops individual entries missing required fields, keeping the valid ones", () => {
    const valid = loc(NEW_YORK);
    const raw = JSON.stringify([valid, { id: "bad", city: "Nowhere" }, { totally: "wrong shape" }]);
    expect(resolveStoredLocations(raw)).toEqual([valid]);
  });

  it("de-duplicates by cityId, keeping the first occurrence", () => {
    const first = loc(NEW_YORK);
    const duplicate = { ...loc(NEW_YORK), id: "different-instance-id" };
    const raw = JSON.stringify([first, duplicate]);
    expect(resolveStoredLocations(raw)).toEqual([first]);
  });

  it("truncates to MAX_SAVED_LOCATIONS rather than trusting an over-long persisted list", () => {
    const many = Array.from({ length: MAX_SAVED_LOCATIONS + 5 }, (_, i) => ({
      id: `id-${i}`,
      cityId: `city-${i}`,
      city: `City ${i}`,
      country: "Country",
      timeZone: "UTC",
    }));
    const result = resolveStoredLocations(JSON.stringify(many));
    expect(result).toHaveLength(MAX_SAVED_LOCATIONS);
    expect(result[0].id).toBe("id-0");
  });

  it("rejects entries with empty-string required fields", () => {
    const raw = JSON.stringify([{ id: "", cityId: "x", city: "X", country: "Y", timeZone: "UTC" }]);
    expect(resolveStoredLocations(raw)).toEqual([]);
  });
});

describe("resolveInitialLocations", () => {
  it("seeds the example locations on a genuine first visit (raw === null)", () => {
    const result = resolveInitialLocations(null, "Europe/Paris", nextId);
    expect(result.map((l) => l.city).sort()).toEqual(["Dubai", "New York", "Tokyo"]);
  });

  it("respects a deliberately empty stored list rather than re-seeding examples", () => {
    const result = resolveInitialLocations("[]", "Europe/Paris", nextId);
    expect(result).toEqual([]);
  });

  it("respects a non-empty stored list exactly, ignoring the example set entirely", () => {
    const stored = [loc(PARIS)];
    const result = resolveInitialLocations(serializeLocations(stored), "Europe/London", nextId);
    expect(result).toEqual(stored);
  });

  it("falls back safely (not to examples) for malformed stored JSON", () => {
    // Distinct from "null": a non-null but corrupted value should degrade
    // to resolveStoredLocations' own empty-array safety net, not silently
    // re-seed examples as if nothing had ever been saved.
    expect(resolveInitialLocations("{not valid", "Europe/Paris", nextId)).toEqual([]);
  });
});

describe("createSavedLocation", () => {
  it("carries the directory entry's identity and display data, with the caller-supplied instance id", () => {
    const location = createSavedLocation(PARIS, "instance-1");
    expect(location).toEqual({ id: "instance-1", cityId: PARIS.id, city: "Paris", country: "France", timeZone: "Europe/Paris" });
  });
});
