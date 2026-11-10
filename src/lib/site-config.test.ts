import { describe, expect, it } from "vitest";
import { isPrimaryNavItemActive, primaryNav } from "./site-config";

describe("isPrimaryNavItemActive", () => {
  it("matches when the current pathname equals the nav item's href exactly", () => {
    expect(isPrimaryNavItemActive("/stopwatch", "/stopwatch")).toBe(true);
  });

  it("does not match a different route", () => {
    expect(isPrimaryNavItemActive("/countdown-timer", "/stopwatch")).toBe(false);
  });

  it("does not match when pathname is null (e.g. not yet resolved)", () => {
    expect(isPrimaryNavItemActive(null, "/stopwatch")).toBe(false);
  });

  it("is exact — a sub-path under a nav route is not considered active", () => {
    expect(isPrimaryNavItemActive("/stopwatch/extra", "/stopwatch")).toBe(false);
  });

  it("every primaryNav item is active for its own href and inactive for every other item's href", () => {
    for (const current of primaryNav) {
      for (const other of primaryNav) {
        expect(isPrimaryNavItemActive(current.href, other.href)).toBe(current.href === other.href);
      }
    }
  });
});
