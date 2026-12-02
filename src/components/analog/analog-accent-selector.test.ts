import { describe, expect, it } from "vitest";
import { ANALOG_ACCENT_SWATCHES } from "./analog-accent-selector";

// A plain data-shape assertion, not a DOM/RTL test — mirrors
// analog-face-selector.test.ts. Confirms the four curated accents are
// exactly what's selectable, each with a real product name (never just a
// colour) and a colour source, without needing to render anything.
describe("ANALOG_ACCENT_SWATCHES", () => {
  it("exposes exactly Ember, Precision Blue, Emerald, and Graphite, in that order", () => {
    expect(ANALOG_ACCENT_SWATCHES.map((swatch) => swatch.id)).toEqual(["ember", "precision-blue", "emerald", "graphite"]);
  });

  it("gives every swatch a non-empty visible product name", () => {
    expect(ANALOG_ACCENT_SWATCHES.map((swatch) => swatch.label)).toEqual([
      "Ember",
      "Precision Blue",
      "Emerald",
      "Graphite",
    ]);
  });

  it("sources every swatch's colour from a static CSS variable reference, never a raw hex/computed value", () => {
    for (const swatch of ANALOG_ACCENT_SWATCHES) {
      expect(swatch.colorVar.startsWith("var(--")).toBe(true);
    }
  });

  it("colours each dot with a static class for the same token (no inline style, which the CSP blocks)", () => {
    for (const swatch of ANALOG_ACCENT_SWATCHES) {
      expect(swatch.swatchClass).toBe(`bg-[${swatch.colorVar}]`);
    }
  });

  it("has Ember reference the fixed brand --accent-ember token (not --accent, which a timer colour scope overrides)", () => {
    const ember = ANALOG_ACCENT_SWATCHES.find((swatch) => swatch.id === "ember");
    expect(ember?.colorVar).toBe("var(--accent-ember)");
  });
});
