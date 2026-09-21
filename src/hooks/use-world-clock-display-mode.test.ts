import { describe, expect, it } from "vitest";
import { resolveStoredWorldClockDisplayMode } from "./use-world-clock-display-mode";

describe("resolveStoredWorldClockDisplayMode", () => {
  it("defaults to digital when nothing is stored", () => {
    expect(resolveStoredWorldClockDisplayMode(null)).toBe("digital");
  });

  it("resolves the literal \"digital\" to digital", () => {
    expect(resolveStoredWorldClockDisplayMode("digital")).toBe("digital");
  });

  it("resolves the literal \"analog\" to analog", () => {
    expect(resolveStoredWorldClockDisplayMode("analog")).toBe("analog");
  });

  it("falls back to digital for any malformed or unrecognized value", () => {
    expect(resolveStoredWorldClockDisplayMode("")).toBe("digital");
    expect(resolveStoredWorldClockDisplayMode("ANALOG")).toBe("digital");
    expect(resolveStoredWorldClockDisplayMode("precision")).toBe("digital");
    expect(resolveStoredWorldClockDisplayMode("{}")).toBe("digital");
  });
});
