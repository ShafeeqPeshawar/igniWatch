import type { AmbientSoundId } from "./ambient-sounds";

/**
 * Phase 8A — the pure Ambient playback state model. Framework-independent,
 * no DOM/browser dependency, testable without real audio (see
 * ambient-playback.test.ts) — the same discipline every other domain
 * module in `lib/` already follows.
 *
 * Four statuses, not three, is the whole design: `"interrupted"` is what
 * lets a future Alarm integration (Phase 8D, not wired here) tell "was
 * playing, now suspended for an alarm, eligible to auto-resume" apart from
 * `"paused"` ("the user explicitly paused this — leave it alone"), with no
 * second boolean needed to remember "was it playing before?" — the status
 * itself is that memory. This file defines and tests that contract; it is
 * never imported by any Alarm/Reminder/Countdown/Pomodoro code in Phase 8A.
 */
export type AmbientPlaybackStatus = "idle" | "playing" | "paused" | "interrupted";

export type AmbientPlaybackState = {
  selectedSoundId: AmbientSoundId | null;
  status: AmbientPlaybackStatus;
  /** Normalized 0.0–1.0, independent of `muted` — see resolveEffectiveVolume. */
  volume: number;
  muted: boolean;
};

export const DEFAULT_AMBIENT_VOLUME = 0.6;

export const INITIAL_AMBIENT_PLAYBACK_STATE: AmbientPlaybackState = {
  selectedSoundId: null,
  status: "idle",
  volume: DEFAULT_AMBIENT_VOLUME,
  muted: false,
};

export function clampAmbientVolume(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Muting never changes the stored `volume` — only the audible result. Unmuting restores exactly the prior volume. */
export function resolveEffectiveVolume(state: AmbientPlaybackState): number {
  return state.muted ? 0 : state.volume;
}

/**
 * Updates the one active sound selection. Never changes `status` itself —
 * selecting a sound while idle/paused/interrupted does not start playback
 * (see docs/PERFORMANCE.md's autoplay-safety discipline, applied here:
 * only an explicit `playAmbientSound` call may begin audio). Selecting
 * while already `"playing"` is the one-sound-at-a-time "switch" case
 * (Rain playing → select Wind → Wind is now the one active sound) — it
 * stays `"playing"`, since only the selection changed, never two sounds.
 */
export function selectAmbientSound(state: AmbientPlaybackState, soundId: AmbientSoundId): AmbientPlaybackState {
  if (state.selectedSoundId === soundId) return state;
  return { ...state, selectedSoundId: soundId };
}

/**
 * No-op without a selection — there is nothing to play yet. No-op if
 * already playing. Also a no-op while `"interrupted"` (Phase 8D) — an
 * Alarm that paused Ambient remains fully authoritative until it ends
 * the interruption itself (`endAmbientInterruption`); Play must never
 * be able to silently override that from underneath an active Alarm.
 */
export function playAmbientSound(state: AmbientPlaybackState): AmbientPlaybackState {
  if (state.selectedSoundId === null) return state;
  if (state.status === "playing" || state.status === "interrupted") return state;
  return { ...state, status: "playing" };
}

/** Only a currently-`"playing"` sound can be explicitly paused by the user. */
export function pauseAmbientSound(state: AmbientPlaybackState): AmbientPlaybackState {
  if (state.status !== "playing") return state;
  return { ...state, status: "paused" };
}

export function setAmbientVolume(state: AmbientPlaybackState, volume: number): AmbientPlaybackState {
  return { ...state, volume: clampAmbientVolume(volume) };
}

export function setAmbientMuted(state: AmbientPlaybackState, muted: boolean): AmbientPlaybackState {
  if (state.muted === muted) return state;
  return { ...state, muted };
}

/**
 * The frozen Phase 8 Alarm-interruption contract (architecture only — no
 * Alarm code calls this in Phase 8A). Only a `"playing"` sound transitions
 * to `"interrupted"`; an already-`"paused"` (user-paused) or `"idle"`
 * sound has no side effect at all, matching the approved product decision
 * exactly: "If Ambient was already PAUSED before the Alarm... Ambient
 * remains paused" and "If no Ambient was active: Alarm has no Ambient
 * side effect."
 */
export function beginAmbientInterruption(state: AmbientPlaybackState): AmbientPlaybackState {
  if (state.status !== "playing") return state;
  return { ...state, status: "interrupted" };
}

/**
 * The other half of the same contract: only a sound that was suspended
 * *for* an interruption (`"interrupted"`) resumes automatically. A
 * `"paused"` or `"idle"` sound is left exactly as it was — resume is only
 * ever warranted when the status itself says playback was active
 * immediately before the interruption began.
 */
export function endAmbientInterruption(state: AmbientPlaybackState): AmbientPlaybackState {
  if (state.status !== "interrupted") return state;
  return { ...state, status: "playing" };
}
