"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  playCompletionSound,
  resolveStoredSoundPreference,
  type CompletionSoundId,
} from "@/lib/audio/completion-sounds";
import { resolveStoredRingDuration, type RingDurationId } from "@/lib/audio/alarm-schedule";
import { createAlarmSession } from "@/lib/audio/alarm-session";

export const SOUND_STORAGE_KEY = "igniwatch-countdown-sound";
export const RING_DURATION_STORAGE_KEY = "igniwatch-countdown-ring-duration";

type AudioContextConstructor = typeof AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === "undefined") return undefined;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextConstructor }).webkitAudioContext
  );
}

/**
 * Only ever called from the mount-time restoration effect below, where
 * `window` is always available (effects never run during SSR) — this
 * still defends against `localStorage` access throwing (private
 * browsing, disabled storage) rather than assuming it never does.
 * Exported for direct unit testing against a fake `window`/`localStorage`.
 */
export function readStoredSoundId(): CompletionSoundId {
  try {
    return resolveStoredSoundPreference(window.localStorage.getItem(SOUND_STORAGE_KEY));
  } catch {
    return resolveStoredSoundPreference(null);
  }
}

export function readStoredRingDuration(): RingDurationId {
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
  // Deterministic, identical on the server and on the client's very
  // first render — the hydration-mismatch fix. Reading localStorage
  // here (as this used to) meant the browser's first render already
  // reflected a genuinely-saved, non-default preference while the
  // server render never could, which is exactly what produced React's
  // hydration-mismatch error for any user who'd ever changed this
  // setting. The real saved values (if any) are restored just below,
  // once mounted.
  const [soundId, setSoundIdState] = useState<CompletionSoundId>(() => resolveStoredSoundPreference(null));
  const [ringDuration, setRingDurationState] = useState<RingDurationId>(() => resolveStoredRingDuration(null));
  // Tracks, as real React state (not a ref), whether the mount-time
  // restoration effect below has actually applied the real saved
  // values yet. This — not a ref-based "have I run once" counter, which
  // an earlier version of this fix used — is what makes the two
  // persistence effects below safe under React Strict Mode's extra
  // setup/cleanup/setup cycle: Strict Mode invokes an effect's setup
  // twice using the *same* render's closures, with no re-render in
  // between, so a ref flipped during the first invocation would already
  // read as "done" by the second invocation despite soundId/ringDuration
  // still being the stale, pre-restoration default in that very closure
  // — a ref and the state it's meant to gate can go out of sync that
  // way, since mutating a ref doesn't trigger a new render. Ordinary
  // React state can't go out of sync like that: both of Strict Mode's
  // synthetic passes still read hasRestored as false, because no real
  // render has happened yet to make it (and soundId/ringDuration) true.
  const [hasRestored, setHasRestored] = useState(false);
  const audioContextRef = useRef<AudioContext | null>(null);
  const alarmSessionRef = useRef<ReturnType<typeof createAlarmSession> | null>(null);

  // Restores the real saved preferences after mount — browser-only by
  // construction (effects never run during SSR), so this never
  // participates in what the server or the first client render
  // produces.
  //
  // react-hooks/set-state-in-effect flags this, but its guidance (sync
  // *from* React, or setState inside a callback subscribed to an
  // external source) doesn't fit this case: localStorage has no
  // same-tab "subscribe" semantics to hand it (the native `storage`
  // event only fires for *other* tabs), and a one-time "read the real
  // value once after mount, having rendered a deterministic default
  // until then" is exactly the mitigation React's own hydration-mismatch
  // guidance recommends for this situation.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSoundIdState(readStoredSoundId());
    setRingDurationState(readStoredRingDuration());
    setHasRestored(true);
  }, []);

  // Without this guard, each effect's own mount-time run (closing over
  // the pre-restoration default above) would overwrite a genuinely
  // different saved preference before the restoration effect's state
  // update above has had a chance to land — see hasRestored's own doc
  // comment for why this must be ordinary state, not a ref.
  useEffect(() => {
    if (!hasRestored) return;
    try {
      window.localStorage.setItem(SOUND_STORAGE_KEY, soundId);
    } catch {
      // Storage unavailable (private browsing, disabled storage) — the
      // preference just won't persist across visits; sound still works
      // for the current session.
    }
  }, [soundId, hasRestored]);

  useEffect(() => {
    if (!hasRestored) return;
    try {
      window.localStorage.setItem(RING_DURATION_STORAGE_KEY, ringDuration);
    } catch {
      // Same graceful degradation as the sound preference above.
    }
  }, [ringDuration, hasRestored]);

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
