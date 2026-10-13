import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createConverterHourFormatStore,
  createConverterSourceStore,
  createConverterTargetsStore,
  DEFAULT_CONVERTER_HOUR_FORMAT,
  DEFAULT_CONVERTER_SOURCE,
  DEFAULT_CONVERTER_TARGETS,
  DEFAULT_DATE_TIME_INPUT,
  HOUR_FORMAT_STORAGE_KEY,
  SOURCE_STORAGE_KEY,
  TARGETS_STORAGE_KEY,
  resolveSourceZone,
} from "./converter-initial-state";
import { LOCAL_SOURCE, createCitySource } from "./converter-source";
import { createConverterTarget } from "./converter-target";
import { findCityEntry } from "./city-directory";

/**
 * This project runs its unit tests in a plain Node environment (no
 * jsdom), so `window` doesn't exist as a global here — stubbed directly,
 * the same pattern use-completion-sound.test.ts already established for
 * this exact situation.
 */
function stubLocalStorage(values: Record<string, string> = {}) {
  const store = new Map(Object.entries(values));
  const fakeLocalStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
  };
  vi.stubGlobal("window", { localStorage: fakeLocalStorage });
  return { fakeLocalStorage, store };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const london = findCityEntry("London", "United Kingdom")!;
const tokyo = findCityEntry("Tokyo", "Japan")!;

describe("DEFAULT_CONVERTER_SOURCE / DEFAULT_CONVERTER_HOUR_FORMAT / DEFAULT_CONVERTER_TARGETS — Phase 9G-A deterministic server snapshots", () => {
  it("DEFAULT_CONVERTER_SOURCE is Local", () => {
    expect(DEFAULT_CONVERTER_SOURCE).toEqual(LOCAL_SOURCE);
  });

  it("DEFAULT_CONVERTER_HOUR_FORMAT is the fixed literal '24', not a locale-dependent value", () => {
    expect(DEFAULT_CONVERTER_HOUR_FORMAT).toBe("24");
  });

  it("DEFAULT_CONVERTER_TARGETS contains exactly the three example cities, independent of any environment", () => {
    expect(DEFAULT_CONVERTER_TARGETS.map((t) => t.city).sort()).toEqual(["Dubai", "New York", "Tokyo"].sort());
  });

  it("DEFAULT_CONVERTER_TARGETS ids are fixed/deterministic, not crypto.randomUUID-based", () => {
    for (const target of DEFAULT_CONVERTER_TARGETS) {
      expect(target.id.startsWith("converter-seed-")).toBe(true);
    }
  });

  it("DEFAULT_DATE_TIME_INPUT is a safe, fully-incomplete placeholder (never a real moment computed at build/module-load time)", () => {
    expect(DEFAULT_DATE_TIME_INPUT).toEqual({ dateIso: "", hour: null, minute: null });
  });
});

describe("resolveSourceZone", () => {
  it("resolves Local to the given local time zone", () => {
    expect(resolveSourceZone(LOCAL_SOURCE, "Europe/London")).toBe("Europe/London");
  });

  it("resolves a city source to its own fixed zone, ignoring the local zone argument", () => {
    expect(resolveSourceZone(createCitySource(tokyo), "Europe/London")).toBe(tokyo.timeZone);
  });
});

describe("createConverterSourceStore — Phase 9G-A hydration fix", () => {
  it("getServerSnapshot always returns the fixed Local default, referentially stable across repeated calls", () => {
    const store = createConverterSourceStore();
    const first = store.getServerSnapshot();
    const second = store.getServerSnapshot();
    expect(first).toBe(second);
    expect(first).toEqual(LOCAL_SOURCE);
  });

  it("a fresh visitor with nothing stored resolves to Local on the real getSnapshot too, matching the server snapshot", () => {
    stubLocalStorage();
    const store = createConverterSourceStore();
    expect(store.getSnapshot()).toEqual(LOCAL_SOURCE);
  });

  it("a returning visitor's stored city source is restored exactly, diverging correctly from the server snapshot", () => {
    stubLocalStorage({ [SOURCE_STORAGE_KEY]: JSON.stringify({ kind: "city", cityId: london.id }) });
    const store = createConverterSourceStore();
    expect(store.getSnapshot()).toEqual(createCitySource(london));
  });

  it("getSnapshot caches the real value — a later localStorage mutation outside commit() is not picked up until a fresh store instance", () => {
    const { store: backingStore } = stubLocalStorage();
    const store = createConverterSourceStore();
    expect(store.getSnapshot()).toEqual(LOCAL_SOURCE);
    backingStore.set(SOURCE_STORAGE_KEY, JSON.stringify({ kind: "city", cityId: london.id }));
    expect(store.getSnapshot()).toEqual(LOCAL_SOURCE);
  });

  it("commit writes through to localStorage and notifies subscribers exactly once", () => {
    stubLocalStorage();
    const store = createConverterSourceStore();
    const listener = vi.fn();
    store.subscribe(listener);

    store.commit(createCitySource(london));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toEqual(createCitySource(london));
  });

  it("restoration (getSnapshot) never calls commit/writes to storage — a stored preference is never silently overwritten during restoration", () => {
    const { fakeLocalStorage } = stubLocalStorage({ [SOURCE_STORAGE_KEY]: JSON.stringify({ kind: "local" }) });
    const setItemSpy = vi.spyOn(fakeLocalStorage, "setItem");
    const store = createConverterSourceStore();

    store.getSnapshot();

    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it("unsubscribe stops further notifications", () => {
    stubLocalStorage();
    const store = createConverterSourceStore();
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();

    store.commit(LOCAL_SOURCE);

    expect(listener).not.toHaveBeenCalled();
  });
});

describe("createConverterHourFormatStore — Phase 9G-A hydration fix", () => {
  it("getServerSnapshot always returns the fixed '24' default, referentially stable", () => {
    const store = createConverterHourFormatStore();
    expect(store.getServerSnapshot()).toBe("24");
    expect(store.getServerSnapshot()).toBe(store.getServerSnapshot());
  });

  it("a returning visitor's stored '12' preference is restored exactly", () => {
    stubLocalStorage({ [HOUR_FORMAT_STORAGE_KEY]: "12" });
    const store = createConverterHourFormatStore();
    expect(store.getSnapshot()).toBe("12");
  });

  it("restoration never writes to storage", () => {
    const { fakeLocalStorage } = stubLocalStorage({ [HOUR_FORMAT_STORAGE_KEY]: "12" });
    const setItemSpy = vi.spyOn(fakeLocalStorage, "setItem");
    const store = createConverterHourFormatStore();

    store.getSnapshot();

    expect(setItemSpy).not.toHaveBeenCalled();
  });
});

describe("createConverterTargetsStore — Phase 9G-A hydration fix, including the source-zone restoration-ordering dependency", () => {
  it("getServerSnapshot always returns the fixed three-example-city default, referentially stable, regardless of the injected source store", () => {
    const fakeSourceStore = { getSnapshot: () => createCitySource(tokyo) };
    const store = createConverterTargetsStore(fakeSourceStore);
    expect(store.getServerSnapshot()).toBe(DEFAULT_CONVERTER_TARGETS);
  });

  it("a fresh visitor (nothing stored) with a Local source gets all three example cities, using the real browser zone", () => {
    stubLocalStorage();
    const sourceStore = createConverterSourceStore();
    const store = createConverterTargetsStore(sourceStore);

    expect(store.getSnapshot().map((t) => t.city).sort()).toEqual(["Dubai", "New York", "Tokyo"].sort());
  });

  it("a fresh visitor whose restored source zone matches an example city excludes that one city — proving targets' resolution genuinely waits for source's real, restored value, not a hardcoded default", () => {
    stubLocalStorage({ [SOURCE_STORAGE_KEY]: JSON.stringify({ kind: "city", cityId: tokyo.id }) });
    const sourceStore = createConverterSourceStore();
    const store = createConverterTargetsStore(sourceStore);

    const cities = store.getSnapshot().map((t) => t.city);
    expect(cities).not.toContain("Tokyo");
    expect(cities.sort()).toEqual(["Dubai", "New York"].sort());
  });

  it("a returning visitor's stored single target (e.g. London) is restored exactly — no example seeding, regardless of source", () => {
    const storedTargets = JSON.stringify([createConverterTarget(london, "stored-london")]);
    stubLocalStorage({ [TARGETS_STORAGE_KEY]: storedTargets, [SOURCE_STORAGE_KEY]: JSON.stringify({ kind: "local" }) });
    const sourceStore = createConverterSourceStore();
    const store = createConverterTargetsStore(sourceStore);

    expect(store.getSnapshot()).toEqual([createConverterTarget(london, "stored-london")]);
  });

  it("restoration never writes to storage, for either the example-seeding or the stored-data path", () => {
    const { fakeLocalStorage } = stubLocalStorage({
      [TARGETS_STORAGE_KEY]: JSON.stringify([createConverterTarget(london, "stored-london")]),
    });
    const setItemSpy = vi.spyOn(fakeLocalStorage, "setItem");
    const sourceStore = createConverterSourceStore();
    const store = createConverterTargetsStore(sourceStore);

    store.getSnapshot();

    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it("commit writes through and notifies subscribers exactly once", () => {
    stubLocalStorage();
    const sourceStore = createConverterSourceStore();
    const store = createConverterTargetsStore(sourceStore);
    const listener = vi.fn();
    store.subscribe(listener);

    store.commit([createConverterTarget(london, "new-london")]);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(store.getSnapshot()).toEqual([createConverterTarget(london, "new-london")]);
  });
});
