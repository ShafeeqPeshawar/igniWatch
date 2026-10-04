import { AMBIENT_SOUNDS, type AmbientSoundId } from "./ambient-sounds";
import { DEFAULT_AMBIENT_VOLUME, clampAmbientVolume } from "./ambient-playback";

/**
 * Phase 8C — the three Ambient values that persist locally, and
 * *only* these three (the frozen product decision): the selected
 * sound, volume, and mute preference. Playback status (`idle`/
 * `playing`/`paused`/`interrupted`), and anything else about the live
 * session, is deliberately absent from this shape — it is never
 * serialized, so a fresh page load can never resurrect "was playing"
 * and auto-start audio without a gesture, preserving the same
 * autoplay-safety discipline every other audio feature in this app
 * already follows.
 */
export type AmbientPreferences = {
  soundId: AmbientSoundId | null;
  volume: number;
  muted: boolean;
};

export const AMBIENT_PREFERENCES_STORAGE_KEY = "igniwatch-ambient-preferences";

export const DEFAULT_AMBIENT_PREFERENCES: AmbientPreferences = {
  soundId: null,
  volume: DEFAULT_AMBIENT_VOLUME,
  muted: false,
};

function isAmbientSoundId(value: unknown): value is AmbientSoundId {
  return typeof value === "string" && AMBIENT_SOUNDS.some((sound) => sound.id === value);
}

/**
 * Resolves a raw, already-JSON-parsed value (or `null`, when nothing is
 * stored yet) into a safe `AmbientPreferences`. Each field falls back to
 * its own default independently — a corrupted `volume` must not discard
 * an otherwise-valid `soundId`/`muted`, mirroring every other partial-
 * corruption-tolerant resolver in this codebase (e.g.
 * `resolveStoredScheduledItems`). Never throws.
 */
export function resolveAmbientPreferences(raw: unknown): AmbientPreferences {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    return DEFAULT_AMBIENT_PREFERENCES;
  }

  const candidate = raw as Record<string, unknown>;

  const soundId = isAmbientSoundId(candidate.soundId) ? candidate.soundId : DEFAULT_AMBIENT_PREFERENCES.soundId;
  const volume = typeof candidate.volume === "number" ? clampAmbientVolume(candidate.volume) : DEFAULT_AMBIENT_PREFERENCES.volume;
  const muted = typeof candidate.muted === "boolean" ? candidate.muted : DEFAULT_AMBIENT_PREFERENCES.muted;

  return { soundId, volume, muted };
}
