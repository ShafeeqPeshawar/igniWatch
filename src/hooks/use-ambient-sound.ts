"use client";

import { useCallback, useState } from "react";
import {
  INITIAL_AMBIENT_PLAYBACK_STATE,
  beginAmbientInterruption,
  endAmbientInterruption,
  pauseAmbientSound,
  playAmbientSound,
  resolveEffectiveVolume,
  selectAmbientSound,
  setAmbientMuted,
  setAmbientVolume,
  type AmbientPlaybackState,
} from "@/lib/audio/ambient-playback";
import type { AmbientSoundId } from "@/lib/audio/ambient-sounds";

/**
 * Phase 8A — the single owner of Ambient playback state for one mounted
 * `/ambient-sounds` page. Deliberately a plain component-scoped
 * `useState` (not a module-level store like `use-alarm-audio-bridge.ts`'s
 * singleton, and not persisted) — the smallest architecture that answers
 * the Phase 8A scope question without deciding the unapproved one:
 * navigating away from `/ambient-sounds` unmounts this hook and the
 * selection/playback state resets. Global, cross-route ownership was
 * explicitly not approved for Phase 8A (see docs/ARCHITECTURE.md, "Phase
 * 8A") and nothing here prevents it being introduced later if a future
 * phase approves it — this hook's shape would simply move to a
 * module-level store the same way `use-alarms.ts`'s did, with its pure
 * `lib/audio/ambient-playback.ts` core completely unchanged.
 *
 * Phase 8A renders no `<audio>` element and calls none of the
 * `AudioContext`/`HTMLAudioElement` APIs — every exported action here is
 * the real, final state transition, but nothing plays sound yet, because
 * no audio asset exists yet (Phase 8B). `beginInterruption`/`endInterruption`
 * exist on this hook for the same reason they exist in the pure module:
 * they are the future Alarm-integration surface, not called by anything
 * in Phase 8A.
 */
export function useAmbientSound() {
  const [state, setState] = useState<AmbientPlaybackState>(INITIAL_AMBIENT_PLAYBACK_STATE);

  const selectSound = useCallback((soundId: AmbientSoundId) => {
    setState((previous) => selectAmbientSound(previous, soundId));
  }, []);

  const play = useCallback(() => {
    setState((previous) => playAmbientSound(previous));
  }, []);

  const pause = useCallback(() => {
    setState((previous) => pauseAmbientSound(previous));
  }, []);

  const setVolume = useCallback((volume: number) => {
    setState((previous) => setAmbientVolume(previous, volume));
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    setState((previous) => setAmbientMuted(previous, muted));
  }, []);

  const beginInterruption = useCallback(() => {
    setState((previous) => beginAmbientInterruption(previous));
  }, []);

  const endInterruption = useCallback(() => {
    setState((previous) => endAmbientInterruption(previous));
  }, []);

  return {
    selectedSoundId: state.selectedSoundId,
    status: state.status,
    volume: state.volume,
    muted: state.muted,
    effectiveVolume: resolveEffectiveVolume(state),
    selectSound,
    play,
    pause,
    setVolume,
    setMuted,
    beginInterruption,
    endInterruption,
  };
}
