import { describe, expect, it } from "vitest";
import { resolveStoredDisplayMode } from "./use-stopwatch-display-mode";

describe("resolveStoredDisplayMode", () => {
  it("defaults to digital when nothing is stored", () => {
    expect(resolveStoredDisplayMode(null)).toBe("digital");
  });

  it("resolves the literal \"digital\" to digital", () => {
    expect(resolveStoredDisplayMode("digital")).toBe("digital");
  });

  it("resolves the literal \"analog\" to analog", () => {
    expect(resolveStoredDisplayMode("analog")).toBe("analog");
  });

  it("resolves the literal \"minimalist\" to minimalist", () => {
    expect(resolveStoredDisplayMode("minimalist")).toBe("minimalist");
  });

  it("falls back to digital for any malformed or unrecognized value", () => {
    expect(resolveStoredDisplayMode("")).toBe("digital");
    expect(resolveStoredDisplayMode("ANALOG")).toBe("digital");
    expect(resolveStoredDisplayMode("Minimalist")).toBe("digital");
    expect(resolveStoredDisplayMode("minimal")).toBe("digital");
    expect(resolveStoredDisplayMode("precision")).toBe("digital");
    expect(resolveStoredDisplayMode("{}")).toBe("digital");
  });
});
