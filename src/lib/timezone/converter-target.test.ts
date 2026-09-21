import { describe, expect, it } from "vitest";
import { findCityEntry, type CityEntry } from "./city-directory";
import {
  MAX_CONVERTER_TARGETS,
  addTarget,
  createConverterTarget,
  isDuplicateTarget,
  moveTargetDown,
  moveTargetUp,
  removeTarget,
  resolveExampleTargets,
  resolveInitialTargets,
  resolveStoredTargets,
  serializeTargets,
  type ConverterTarget,
} from "./converter-target";

const NEW_YORK = findCityEntry("New York", "United States")!;
const DUBAI = findCityEntry("Dubai", "United Arab Emirates")!;
const TOKYO = findCityEntry("Tokyo", "Japan")!;
const PESHAWAR = findCityEntry("Peshawar", "Pakistan")!;

let idCounter = 0;
function nextId(): string {
  idCounter += 1;
  return `id-${idCounter}`;
}

function target(entry: CityEntry): ConverterTarget {
  return createConverterTarget(entry, nextId());
}

describe("MAX_CONVERTER_TARGETS", () => {
  it("is smaller than World Clock's saved-location maximum, deliberately", () => {
    expect(MAX_CONVERTER_TARGETS).toBe(5);
  });
});

describe("addTarget", () => {
  it("adds to an empty list", () => {
    const result = addTarget([], NEW_YORK, "a");
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.targets).toHaveLength(1);
  });

  it("rejects a duplicate directory city", () => {
    const first = addTarget([], NEW_YORK, "a");
    const targets = first.ok ? first.targets : [];
    const second = addTarget(targets, NEW_YORK, "b");
    expect(second).toEqual({ ok: false, reason: "duplicate" });
  });

  it("refuses to add past the max without evicting anything", () => {
    let targets: ConverterTarget[] = [];
    for (let i = 0; i < MAX_CONVERTER_TARGETS; i++) {
      targets = [...targets, { id: `x${i}`, cityId: `city-${i}`, city: `City ${i}`, country: "X", timeZone: "UTC" }];
    }
    const result = addTarget(targets, NEW_YORK, "overflow");
    expect(result).toEqual({ ok: false, reason: "limit-reached" });
    expect(targets).toHaveLength(MAX_CONVERTER_TARGETS);
  });
});

describe("removeTarget / moveTargetUp / moveTargetDown", () => {
  it("removes the matching target", () => {
    const a = target(NEW_YORK);
    const b = target(DUBAI);
    expect(removeTarget([a, b], a.id)).toEqual([b]);
  });

  it("is a no-op removing a nonexistent id", () => {
    const a = target(NEW_YORK);
    expect(removeTarget([a], "nope")).toEqual([a]);
  });

  it("moves a middle item up and down", () => {
    const a = target(NEW_YORK);
    const b = target(DUBAI);
    const c = target(TOKYO);
    expect(moveTargetUp([a, b, c], b.id)).toEqual([b, a, c]);
    expect(moveTargetDown([a, b, c], b.id)).toEqual([a, c, b]);
  });

  it("moving the first item up, or the last down, is a safe no-op", () => {
    const a = target(NEW_YORK);
    const b = target(DUBAI);
    expect(moveTargetUp([a, b], a.id)).toEqual([a, b]);
    expect(moveTargetDown([a, b], b.id)).toEqual([a, b]);
  });
});

describe("isDuplicateTarget", () => {
  it("compares by directory identity, not display string", () => {
    const existing = [target(NEW_YORK)];
    expect(isDuplicateTarget(existing, NEW_YORK)).toBe(true);
    expect(isDuplicateTarget(existing, DUBAI)).toBe(false);
  });
});

describe("resolveExampleTargets", () => {
  it("resolves the approved New York / Dubai / Tokyo examples when the source doesn't collide", () => {
    const examples = resolveExampleTargets("Europe/Paris", nextId);
    expect(examples.map((e) => e.city).sort()).toEqual(["Dubai", "New York", "Tokyo"]);
  });

  it("excludes an example whose zone matches the source", () => {
    const examples = resolveExampleTargets("Asia/Tokyo", nextId);
    expect(examples.some((e) => e.city === "Tokyo")).toBe(false);
    expect(examples.map((e) => e.city).sort()).toEqual(["Dubai", "New York"]);
  });

  it("is generic — filters by zone equality against whatever source is passed, not a hardcoded assumption", () => {
    const examples = resolveExampleTargets("Asia/Dubai", nextId);
    expect(examples.some((e) => e.timeZone === "Asia/Dubai")).toBe(false);
  });
});

describe("resolveInitialTargets", () => {
  it("seeds examples on a genuine first visit (raw === null)", () => {
    const result = resolveInitialTargets(null, "Europe/Paris", nextId);
    expect(result.map((t) => t.city).sort()).toEqual(["Dubai", "New York", "Tokyo"]);
  });

  it("respects a deliberately empty stored list rather than re-seeding examples", () => {
    expect(resolveInitialTargets("[]", "Europe/Paris", nextId)).toEqual([]);
  });

  it("respects a non-empty stored list exactly, ignoring the example set", () => {
    const stored = [target(PESHAWAR)];
    expect(resolveInitialTargets(serializeTargets(stored), "Europe/London", nextId)).toEqual(stored);
  });
});

describe("resolveStoredTargets", () => {
  it("returns empty for nothing stored", () => {
    expect(resolveStoredTargets(null)).toEqual([]);
  });

  it("returns empty for malformed JSON", () => {
    expect(resolveStoredTargets("{bad")).toEqual([]);
  });

  it("round-trips valid targets via serializeTargets", () => {
    const targets = [target(NEW_YORK), target(PESHAWAR)];
    expect(resolveStoredTargets(serializeTargets(targets))).toEqual(targets);
  });

  it("drops malformed individual entries, keeping valid ones", () => {
    const valid = target(NEW_YORK);
    const raw = JSON.stringify([valid, { totally: "wrong" }]);
    expect(resolveStoredTargets(raw)).toEqual([valid]);
  });

  it("de-duplicates by cityId, first occurrence wins", () => {
    const first = target(NEW_YORK);
    const duplicate = { ...target(NEW_YORK), id: "different-instance" };
    expect(resolveStoredTargets(JSON.stringify([first, duplicate]))).toEqual([first]);
  });

  it("truncates to MAX_CONVERTER_TARGETS rather than trusting an over-long persisted list", () => {
    const many = Array.from({ length: MAX_CONVERTER_TARGETS + 3 }, (_, i) => ({
      id: `id-${i}`,
      cityId: `city-${i}`,
      city: `City ${i}`,
      country: "Country",
      timeZone: "UTC",
    }));
    const result = resolveStoredTargets(JSON.stringify(many));
    expect(result).toHaveLength(MAX_CONVERTER_TARGETS);
  });
});
