import { describe, expect, it } from "vitest";
import { resolveStoredAnalogAccent, resolveStoredAnalogFace } from "./analog-preferences";

describe("resolveStoredAnalogFace", () => {
  it("defaults to precision when nothing is stored", () => {
    expect(resolveStoredAnalogFace(null)).toBe("precision");
  });

  it("accepts each known face id", () => {
    expect(resolveStoredAnalogFace("precision")).toBe("precision");
    expect(resolveStoredAnalogFace("minimal")).toBe("minimal");
    expect(resolveStoredAnalogFace("classic")).toBe("classic");
  });

  it("falls back to precision for an empty string", () => {
    expect(resolveStoredAnalogFace("")).toBe("precision");
  });

  it("falls back to precision for an unknown value", () => {
    expect(resolveStoredAnalogFace("modern")).toBe("precision");
  });

  it("falls back to precision for other malformed or unrecognized values", () => {
    expect(resolveStoredAnalogFace("PRECISION")).toBe("precision");
    expect(resolveStoredAnalogFace("{}")).toBe("precision");
    expect(resolveStoredAnalogFace("<svg onload=alert(1)>")).toBe("precision");
  });
});

describe("resolveStoredAnalogAccent", () => {
  it("defaults to ember when nothing is stored", () => {
    expect(resolveStoredAnalogAccent(null)).toBe("ember");
  });

  it("accepts each known accent id", () => {
    expect(resolveStoredAnalogAccent("ember")).toBe("ember");
    expect(resolveStoredAnalogAccent("precision-blue")).toBe("precision-blue");
    expect(resolveStoredAnalogAccent("emerald")).toBe("emerald");
    expect(resolveStoredAnalogAccent("graphite")).toBe("graphite");
  });

  it("falls back to ember for an empty string", () => {
    expect(resolveStoredAnalogAccent("")).toBe("ember");
  });

  it("falls back to ember for an unknown value", () => {
    expect(resolveStoredAnalogAccent("cobalt")).toBe("ember");
  });

  it("falls back to ember for other malformed or unrecognized values", () => {
    expect(resolveStoredAnalogAccent("EMBER")).toBe("ember");
    expect(resolveStoredAnalogAccent("{}")).toBe("ember");
    expect(resolveStoredAnalogAccent("rgb(255,0,0)")).toBe("ember");
  });
});
