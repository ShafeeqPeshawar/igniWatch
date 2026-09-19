"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  playCompletionSound,
  resolveStoredSoundPreference,
  type CompletionSoundId,
} from "@/lib/audio/completion-sounds";
import { resolveStoredRingDuration, type RingDurationId } from "@/lib/audio/alarm-schedule";
import { createAlarmSession } from "@/lib/audio/alarm-session";

const SOUND_STORAGE_KEY = "igniwatch-countdown-sound";
const RING_DURATION_STORAGE_KEY = "igniwatch-countdown-ring-duration";

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  );
}

function readStoredSoundId(): CompletionSoundId {
  if (typeof window === "undefined") return resolveStoredSoundPreference(null);
  try {
    return resolveStoredSoundPreference(window.localStorage.getItem(SOUND_STORAGE_KEY));
  } catch {
    return resolveStoredSoundPreference(null);
  }
}

function readStoredRingDuration(): RingDurationId {
  if (typeof window === "undefined") return resolveStoredRingDuration(null);
  try {
    return resolveStoredRingDuration(window.localStorage.getItem(RING_DURATION_STORAGE_KEY));
  } catch {
    return resolveStoredRingDuration(null);
  }
}

/**
 * Manages the selected completion sound, ring duration, and the repeating
 * alarm session that plays them when a countdown completes — see
 * src/lib/audio/alarm-session.ts for the repetition mechanism itself
 * (kept independent and separately testable). Both preferences persist
 * under their own `localStorage` keys — see resolveStoredSoundPreference
 * and resolveStoredRingDuration for how invalid/legacy stored values are
 * handled.
 *
 * Autoplay note: browsers require an AudioContext to be created/resumed
 * following a genuine user gesture before it can produce sound at all;
 * `primeAudio` does that and is called from every click handler that might
 * need audio (Start, and every control in the sound menu). Once primed,
 * playing later — even minutes later, when a countdown actually completes
 * — is permitted, since autoplay permission is keyed off the page having
 * *ever* received a gesture. See docs/PERFORMANCE.md.
 */
export function useCompletionSound() {
  const [soundId, setSoundIdState] = useState<CompletionSoundId>(readStoredSoundId);
  const [ringDuration, setRingDurationState] = useState<RingDurationId>(readStoredRingDuration);
  const audioContextRef = useRef<AudioContext | null>(null);
  const alarmSessionRef = useRef<ReturnType<typeof createAlarmSession> | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, soundId);
    } catch {
      // Storage unavailable (private browsing, disabled storage) — the
      // preference just won't persist across visits; sound still works
      // for the current session.
    }
  }, [soundId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(RING_DURATION_STORAGE_KEY, ringDuration);
    } catch {
      // Same graceful degradation as the sound preference above.
    }
  }, [ringDuration]);

  // Stop any active repeating alarm on unmount — belt-and-suspenders
  // alongside CountdownApp's own effect cleanup (which stops it whenever
  // countdown.status changes away from "completed"); this covers the case
  // where the whole component tree unmounts directly mid-ring.
  useEffect(() => {
    return () => {
      alarmSessionRef.current?.stop();
    };
  }, []);

  const primeAudio = useCallback(() => {
    if (!audioContextRef.current) {
      const AudioContextClass = getAudioContextConstructor();
      if (!AudioContextClass) return; // Unsupported — sound simply won't play.
      audioContextRef.current = new AudioContextClass();
    }
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume().catch(() => {});
    }
    // Created here (an event handler), not during render — refs must only
    // be read/written outside render, and this only ever needs to exist
    // once a gesture has happened anyway (nothing can complete, and so
    // nothing can start ringing, before Start has been clicked at least
    // once, which always calls primeAudio first).
    if (!alarmSessionRef.current) {
      alarmSessionRef.current = createAlarmSession(() => audioContextRef.current);
    }
  }, []);

  // Starts (or restarts) the repeating alarm for the current sound, using
  // the stored ring-duration preference by default. `overrideRingDuration`
  // is additive, for callers that need a specific ring behavior for one
  // event type regardless of the user's stored preference (Pomodoro's
  // ordinary phase transitions always ring "once", independent of whatever
  // ring duration is configured — see use-pomodoro.ts) without touching
  // what Countdown's existing, unparameterized `startAlarm()` calls do.
  // Always safe to call — the session itself stops any prior run first, so
  // repeated completions can never stack sessions.
  const startAlarm = useCallback(
    (overrideRingDuration?: RingDurationId) => {
      alarmSessionRef.current?.start(soundId, overrideRingDuration ?? ringDuration);
    },
    [soundId, ringDuration],
  );

  const stopAlarm = useCallback(() => {
    alarmSessionRef.current?.stop();
  }, []);

  // A preview always plays the chosen sound exactly once, regardless of
  // the current ring-duration setting or whether an alarm is presently
  // ringing — it never touches the alarm session, so it can't create an
  // overlapping repeating instance.
  const previewSound = useCallback((id: CompletionSoundId) => {
    const context = audioContextRef.current;
    if (!context) return;
    playCompletionSound(context, id);
  }, []);

  const setSoundId = useCallback((id: CompletionSoundId) => {
    setSoundIdState(id);
    // Selecting "Sound off" silences an active alarm immediately, per the
    // product requirement — any other sound change takes effect only for
    // the *next* completion, not retroactively on one already ringing.
    if (id === "none") {
      alarmSessionRef.current?.stop();
    }
  }, []);

  const setRingDuration = useCallback((id: RingDurationId) => setRingDurationState(id), []);

  return {
    soundId,
    setSoundId,
    ringDuration,
    setRingDuration,
    primeAudio,
    startAlarm,
    stopAlarm,
    previewSound,
  };
}
