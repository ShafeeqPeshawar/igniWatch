// Phase 8A — the Ambient Sounds catalogue. Exactly the three sounds named
// in docs/PRODUCT.md's "Sounds" section ("rain, wind, breeze, and similar")
// — treated as the frozen initial Phase 8 catalogue per the Phase 8
// pre-implementation audit, not expanded with sounds common in other apps
// (ocean, forest, café, fireplace, white noise, ...) absent a documented
// requirement.
//
// `assetPath` is a forward-looking contract, not a real file: Phase 8A adds
// no audio asset of any kind (see docs/ARCHITECTURE.md, "Phase 8A"). The
// path shape (`/audio/ambient/<id>.mp3`, served from `public/`) is fixed
// now so Phase 8B's asset work has an unambiguous target location, and so
// nothing about this catalogue's shape needs to change once a real file
// lands at that path.
export type AmbientSoundId = "rain" | "wind" | "breeze";

export type AmbientSoundDefinition = {
  id: AmbientSoundId;
  label: string;
  description: string;
  /** Contract only in Phase 8A — no file exists at this path yet. */
  assetPath: string;
};

export const AMBIENT_SOUNDS: ReadonlyArray<AmbientSoundDefinition> = [
  { id: "rain", label: "Rain", description: "Steady, calming rainfall.", assetPath: "/audio/ambient/rain.mp3" },
  { id: "wind", label: "Wind", description: "A steady, open-air wind.", assetPath: "/audio/ambient/wind.mp3" },
  { id: "breeze", label: "Breeze", description: "A light, gentle breeze.", assetPath: "/audio/ambient/breeze.mp3" },
];

export function findAmbientSound(id: AmbientSoundId): AmbientSoundDefinition {
  const sound = AMBIENT_SOUNDS.find((entry) => entry.id === id);
  if (!sound) throw new Error(`Unknown ambient sound id: ${id}`);
  return sound;
}
