import { findAmbientSound, type AmbientSoundId } from "./ambient-sounds";

/**
 * Phase 8B — the minimal surface `AmbientAudioSession` needs from a real
 * `HTMLAudioElement`, kept as an explicit interface rather than importing
 * the DOM lib type directly into this module's own signature — exactly
 * mirroring `alarm-session.ts`'s own injected `getAudioContext` pattern,
 * for the same reason: this repo's test environment is plain Node (no
 * DOM, see vitest.config.mts), so every test supplies a plain object
 * implementing this shape instead of a real browser element.
 */
export type AmbientAudioElementLike = {
  src: string;
  loop: boolean;
  volume: number;
  muted: boolean;
  play: () => Promise<void> | void;
  pause: () => void;
};

export type AmbientAudioSession = {
  /**
   * Lazily creates the one underlying element on first call, then loads
   * (only if the resolved asset path actually changed — never restarting
   * an already-current source) and plays the given sound. Calling this
   * again with the *same* `soundId` is how "resume" works: the source is
   * left untouched, so a real browser continues from the paused position
   * rather than restarting from the beginning.
   */
  play: (soundId: AmbientSoundId) => void;
  /** Pauses the underlying element without touching its source or position. No-op before any element exists. */
  pause: () => void;
  /** Safe to call before any element exists — applied immediately once one is created. */
  setVolume: (volume: number) => void;
  setMuted: (muted: boolean) => void;
  /** Pauses, releases the underlying element, and clears its source. Call on unmount. */
  dispose: () => void;
};

/**
 * One ambient-sound session owns exactly one lazily-created element for
 * its entire lifetime — switching sounds changes that same element's
 * `src` rather than ever constructing a second one, which is what makes
 * "only one ambient sound audible at a time" and "no duplicate playback
 * objects" structural guarantees rather than something the caller has to
 * get right. `createElement` is called at most once per session.
 */
export function createAmbientAudioSession(createElement: () => AmbientAudioElementLike): AmbientAudioSession {
  let element: AmbientAudioElementLike | null = null;
  let pendingVolume: number | null = null;
  let pendingMuted: boolean | null = null;

  function ensureElement(): AmbientAudioElementLike {
    if (element === null) {
      element = createElement();
      element.loop = true;
      if (pendingVolume !== null) element.volume = pendingVolume;
      if (pendingMuted !== null) element.muted = pendingMuted;
    }
    return element;
  }

  return {
    play(soundId) {
      const target = ensureElement();
      const assetPath = findAmbientSound(soundId).assetPath;
      if (target.src !== assetPath) {
        target.src = assetPath;
      }
      try {
        const result = target.play();
        if (result && typeof (result as Promise<void>).catch === "function") {
          (result as Promise<void>).catch(() => {});
        }
      } catch {
        // Best-effort, matching this codebase's existing AudioContext
        // resume discipline (use-alarm-audio-bridge.ts) — a playback
        // failure (e.g. a missing or unsupported asset) must never throw
        // into the caller.
      }
    },
    pause() {
      element?.pause();
    },
    setVolume(volume) {
      pendingVolume = volume;
      if (element) element.volume = volume;
    },
    setMuted(muted) {
      pendingMuted = muted;
      if (element) element.muted = muted;
    },
    dispose() {
      if (element === null) return;
      element.pause();
      element.src = "";
      element = null;
    },
  };
}
