import { afterEach, describe, expect, it, vi } from "vitest";
import { safeGetItem, safeRemoveItem, safeSetItem } from "./local-storage";

function createFakeLocalStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
}

function createThrowingLocalStorage() {
  return {
    getItem: () => {
      throw new Error("storage disabled");
    },
    setItem: () => {
      throw new Error("storage disabled");
    },
    removeItem: () => {
      throw new Error("storage disabled");
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("local-storage (SSR / no window)", () => {
  it("safeGetItem returns null without throwing", () => {
    expect(safeGetItem("k")).toBeNull();
  });

  it("safeSetItem and safeRemoveItem are silent no-ops without throwing", () => {
    expect(() => safeSetItem("k", "v")).not.toThrow();
    expect(() => safeRemoveItem("k")).not.toThrow();
  });
});

describe("local-storage (working localStorage)", () => {
  it("round-trips a value through set/get", () => {
    const fake = createFakeLocalStorage();
    vi.stubGlobal("window", { localStorage: fake });

    expect(safeGetItem("k")).toBeNull();
    safeSetItem("k", "v");
    expect(safeGetItem("k")).toBe("v");
    safeRemoveItem("k");
    expect(safeGetItem("k")).toBeNull();
  });
});

describe("local-storage (storage throws — private browsing / quota / disabled)", () => {
  it("safeGetItem returns null instead of throwing", () => {
    vi.stubGlobal("window", { localStorage: createThrowingLocalStorage() });
    expect(() => safeGetItem("k")).not.toThrow();
    expect(safeGetItem("k")).toBeNull();
  });

  it("safeSetItem degrades silently instead of throwing", () => {
    vi.stubGlobal("window", { localStorage: createThrowingLocalStorage() });
    expect(() => safeSetItem("k", "v")).not.toThrow();
  });

  it("safeRemoveItem degrades silently instead of throwing", () => {
    vi.stubGlobal("window", { localStorage: createThrowingLocalStorage() });
    expect(() => safeRemoveItem("k")).not.toThrow();
  });
});
