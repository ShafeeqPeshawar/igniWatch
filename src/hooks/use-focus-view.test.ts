import { describe, expect, it } from "vitest";
import { getFocusWrapTarget } from "./use-focus-view";

describe("getFocusWrapTarget", () => {
  it("wraps from the last element to the first on Tab", () => {
    expect(getFocusWrapTarget("last", "first", "last", false)).toBe("first");
  });

  it("wraps from the first element to the last on Shift+Tab", () => {
    expect(getFocusWrapTarget("first", "first", "last", true)).toBe("last");
  });

  it("leaves default behaviour alone in the middle of the trap", () => {
    expect(getFocusWrapTarget("middle", "first", "last", false)).toBeNull();
    expect(getFocusWrapTarget("middle", "first", "last", true)).toBeNull();
  });

  it("leaves default behaviour alone at the first element without Shift", () => {
    expect(getFocusWrapTarget("first", "first", "last", false)).toBeNull();
  });

  it("leaves default behaviour alone at the last element with Shift", () => {
    expect(getFocusWrapTarget("last", "first", "last", true)).toBeNull();
  });

  it("handles a single-element trap (first === last) without infinite-looping either direction", () => {
    expect(getFocusWrapTarget("only", "only", "only", false)).toBe("only");
    expect(getFocusWrapTarget("only", "only", "only", true)).toBe("only");
  });

  it("returns null when nothing is focused yet", () => {
    expect(getFocusWrapTarget(null, "first", "last", false)).toBeNull();
  });
});
