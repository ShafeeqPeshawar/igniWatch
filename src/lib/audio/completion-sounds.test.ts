import { describe, expect, it } from "vitest";
import { COMPLETION_SOUNDS, DEFAULT_COMPLETION_SOUND, resolveStoredSoundPreference } from "./completion-sounds";

describe("resolveStoredSoundPreference", () => {
  it("defaults to the alarm sound when nothing is stored", () => {
    expect(resolveStoredSoundPreference(null)).toBe(DEFAULT_COMPLETION_SOUND);
    expect(DEFAULT_COMPLETION_SOUND).toBe("alarm");
  });

  it("migrates the original boolean-ish preference: on -> default sound, off -> none", () => {
    expect(resolveStoredSoundPreference("on")).toBe(DEFAULT_COMPLETION_SOUND);
    expect(resolveStoredSoundPreference("off")).toBe("none");
  });

  it("passes through an already-valid sound id unchanged", () => {
    for (const sound of COMPLETION_SOUNDS) {
      expect(resolveStoredSoundPreference(sound.id)).toBe(sound.id);
    }
  });

  it("falls back to the default for anything unrecognized, rather than breaking", () => {
    expect(resolveStoredSoundPreference("")).toBe(DEFAULT_COMPLETION_SOUND);
    expect(resolveStoredSoundPreference("siren")).toBe(DEFAULT_COMPLETION_SOUND);
    expect(resolveStoredSoundPreference("true")).toBe(DEFAULT_COMPLETION_SOUND);
  });
});

describe("COMPLETION_SOUNDS", () => {
  it("lists sound off as its own option alongside the named sounds", () => {
    expect(COMPLETION_SOUNDS.map((sound) => sound.id)).toContain("none");
    expect(COMPLETION_SOUNDS.length).toBeGreaterThanOrEqual(6);
  });

  it("gives every option a distinct, human-readable label", () => {
    const labels = COMPLETION_SOUNDS.map((sound) => sound.label);
    expect(new Set(labels).size).toBe(labels.length);
  });
});
