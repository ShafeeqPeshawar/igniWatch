"use client";

import { useCallback, useRef, useState } from "react";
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
import { createAmbientAudioSession, type AmbientAudioSession } from "@/lib/audio/ambient-player";
import type { AmbientSoundId } from "@/lib/audio/ambient-sounds";

/**
 * Phase 8A/8B — the single owner of Ambient playback for one mounted
 * `/ambient-sounds` page. Deliberately a plain component-scoped
 * `useState`/`useRef` pair (not a module-level store like
 * `use-alarm-audio-bridge.ts`'s singleton, and not persisted) — the
 * smallest architecture that answers Phase 8A's own scope question
 * without deciding the unapproved one: navigating away from
 * `/ambient-sounds` unmounts this hook, disposes the session, and the
 * selection/playback state resets. See docs/ARCHITECTURE.md, "Phase 8A."
 *
 * Phase 8B gives this hook a real `AmbientAudioSession`
 * (`lib/audio/ambient-player.ts`) — one lazily-created `HTMLAudioElement`
 * per hook instance, looped, volume/mute mirrored onto its native
 * properties. Every action below keeps the session in sync with the
 * pure `ambient-playback.ts` state it wraps: `setVolume`/`setMuted` are
 * applied to the session immediately and unconditionally (so they're
 * already correct the moment playback later begins, even if the user
 * never touched a slider before pressing Play); `play`/`selectSound`
 * push the current volume/mute onto the session before calling
 * `session.play`, for the same reason. `AmbientPlayerControls` is still
 * rendered `disabled` by its caller in Phase 8B (see
 * `ambient-sounds-app.tsx`) — not because this hook's playback logic is
 * incomplete, but because no real audio asset exists at the catalogue's
 * `assetPath`s yet (Phase 8 pre-implementation audit's own "no fake
 * playback" discipline, carried forward). `beginInterruption`/
 * `endInterruption` remain the future Alarm-integration surface, not
 * called from any Alarm code in Phase 8B either.
 */
export function useAmbientSound() {
  const [state, setState] = useState<AmbientPlaybackState>(INITIAL_AMBIENT_PLAYBACK_STATE);

  const sessionRef = useRef<AmbientAudioSession | null>(null);
  if (sessionRef.current === null) {
    sessionRef.current = createAmbientAudioSession(() => new Audio());
  }
  const session = sessionRef.current;

  const selectSound = useCallback(
    (soundId: AmbientSoundId) => {
      setState((previous) => {
        const next = selectAmbientSound(previous, soundId);
        if (next.status === "playing") {
          session.setVolume(next.volume);
          session.setMuted(next.muted);
          session.play(soundId);
        }
        return next;
      });
    },
    [session],
  );

  const play = useCallback(() => {
    setState((previous) => {
      const next = playAmbientSound(previous);
      if (next.status === "playing" && next.selectedSoundId !== null) {
        session.setVolume(next.volume);
        session.setMuted(next.muted);
        session.play(next.selectedSoundId);
      }
      return next;
    });
  }, [session]);

  const pause = useCallback(() => {
    setState((previous) => {
      const next = pauseAmbientSound(previous);
      if (next.status === "paused") session.pause();
      return next;
    });
  }, [session]);

  const setVolume = useCallback(
    (volume: number) => {
      setState((previous) => {
        const next = setAmbientVolume(previous, volume);
        session.setVolume(next.volume);
        return next;
      });
    },
    [session],
  );

  const setMuted = useCallback(
    (muted: boolean) => {
      setState((previous) => {
        const next = setAmbientMuted(previous, muted);
        session.setMuted(next.muted);
        return next;
      });
    },
    [session],
  );

  const beginInterruption = useCallback(() => {
    setState((previous) => {
      const next = beginAmbientInterruption(previous);
      if (next.status === "interrupted") session.pause();
      return next;
    });
  }, [session]);

  const endInterruption = useCallback(() => {
    setState((previous) => {
      const next = endAmbientInterruption(previous);
      if (next.status === "playing" && next.selectedSoundId !== null) {
        session.setVolume(next.volume);
        session.setMuted(next.muted);
        session.play(next.selectedSoundId);
      }
      return next;
    });
  }, [session]);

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
