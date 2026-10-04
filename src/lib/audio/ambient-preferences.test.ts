import { describe, expect, it } from "vitest";
import { DEFAULT_AMBIENT_PREFERENCES, resolveAmbientPreferences } from "./ambient-preferences";

describe("resolveAmbientPreferences", () => {
  it("returns the default when nothing is stored (null)", () => {
    expect(resolveAmbientPreferences(null)).toEqual(DEFAULT_AMBIENT_PREFERENCES);
  });

  it("returns the default for a non-object value", () => {
    expect(resolveAmbientPreferences("rain")).toEqual(DEFAULT_AMBIENT_PREFERENCES);
    expect(resolveAmbientPreferences(42)).toEqual(DEFAULT_AMBIENT_PREFERENCES);
    expect(resolveAmbientPreferences(true)).toEqual(DEFAULT_AMBIENT_PREFERENCES);
  });

  it("returns the default for an array", () => {
    expect(resolveAmbientPreferences(["rain"])).toEqual(DEFAULT_AMBIENT_PREFERENCES);
  });

  it("passes through a fully valid stored value unchanged", () => {
    expect(resolveAmbientPreferences({ soundId: "wind", volume: 0.35, muted: true })).toEqual({
      soundId: "wind",
      volume: 0.35,
      muted: true,
    });
  });

  it("falls back to null for an unknown sound id", () => {
    expect(resolveAmbientPreferences({ soundId: "ocean", volume: 0.5, muted: false }).soundId).toBeNull();
  });

  it("falls back to null for a non-string sound id", () => {
    expect(resolveAmbientPreferences({ soundId: 7, volume: 0.5, muted: false }).soundId).toBeNull();
  });

  it("clamps an out-of-range volume rather than rejecting the whole object", () => {
    expect(resolveAmbientPreferences({ soundId: "rain", volume: 5, muted: false }).volume).toBe(1);
    expect(resolveAmbientPreferences({ soundId: "rain", volume: -5, muted: false }).volume).toBe(0);
  });

  it("falls back to the default volume for a non-number volume", () => {
    expect(resolveAmbientPreferences({ soundId: "rain", volume: "loud", muted: false }).volume).toBe(
      DEFAULT_AMBIENT_PREFERENCES.volume,
    );
  });

  it("falls back to false for a non-boolean muted", () => {
    expect(resolveAmbientPreferences({ soundId: "rain", volume: 0.5, muted: "yes" }).muted).toBe(false);
  });

  it("recovers valid fields independently when one field is corrupted", () => {
    const result = resolveAmbientPreferences({ soundId: "breeze", volume: "not a number", muted: true });
    expect(result).toEqual({ soundId: "breeze", volume: DEFAULT_AMBIENT_PREFERENCES.volume, muted: true });
  });

  it("ignores unrelated extra fields", () => {
    expect(resolveAmbientPreferences({ soundId: "rain", volume: 0.4, muted: false, extra: "ignored" })).toEqual({
      soundId: "rain",
      volume: 0.4,
      muted: false,
    });
  });
});
