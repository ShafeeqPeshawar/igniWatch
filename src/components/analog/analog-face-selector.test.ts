import { describe, expect, it } from "vitest";
import { ANALOG_FACE_SELECTOR_OPTIONS } from "./analog-face-selector";

// A plain data-shape assertion, not a DOM/RTL test — Phase 6E3 asserted
// Classic could not yet appear; Phase 6E4 implemented it, so this now
// asserts the opposite: all three known faces are present, in the
// expected order, and nothing unrecognized has crept in.
describe("ANALOG_FACE_SELECTOR_OPTIONS", () => {
  it("exposes exactly Precision, Minimal, and Classic, in that order", () => {
    expect(ANALOG_FACE_SELECTOR_OPTIONS.map((option) => option.id)).toEqual(["precision", "minimal", "classic"]);
  });

  it("gives every option a non-empty visible label", () => {
    for (const option of ANALOG_FACE_SELECTOR_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(0);
    }
  });
});
