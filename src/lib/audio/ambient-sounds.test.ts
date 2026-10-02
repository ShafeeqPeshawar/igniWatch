import { describe, expect, it } from "vitest";
import { AMBIENT_SOUNDS, findAmbientSound } from "./ambient-sounds";

describe("AMBIENT_SOUNDS", () => {
  it("lists exactly the three documented sounds", () => {
    expect(AMBIENT_SOUNDS.map((sound) => sound.id)).toEqual(["rain", "wind", "breeze"]);
  });

  it("gives every sound a distinct, human-readable label", () => {
    const labels = AMBIENT_SOUNDS.map((sound) => sound.label);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("gives every sound a distinct asset path contract under /audio/ambient/", () => {
    const paths = AMBIENT_SOUNDS.map((sound) => sound.assetPath);
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) {
      expect(path.startsWith("/audio/ambient/")).toBe(true);
    }
  });
});

describe("findAmbientSound", () => {
  it("resolves every catalogue id to its own definition", () => {
    for (const sound of AMBIENT_SOUNDS) {
      expect(findAmbientSound(sound.id)).toBe(sound);
    }
  });

  it("throws for an id outside the catalogue", () => {
    // @ts-expect-error — deliberately passing an invalid id to prove the guard.
    expect(() => findAmbientSound("ocean")).toThrow();
  });
});
