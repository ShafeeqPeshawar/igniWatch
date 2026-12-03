"use client";

import { useSyncExternalStore } from "react";
import {
  beginAmbientInterruption,
  endAmbientInterruption,
  pauseAmbientSound,
  playAmbientSound,
  resolveEffectiveVolume,
  selectAmbientSound,
  setAmbientMuted,
  setAmbientVolume,
  type AmbientPlaybackState,
  type AmbientPlaybackStatus,
} from "@/lib/audio/ambient-playback";
import {
  AMBIENT_PREFERENCES_STORAGE_KEY,
  DEFAULT_AMBIENT_PREFERENCES,
  resolveAmbientPreferences,
  type AmbientPreferences,
} from "@/lib/audio/ambient-preferences";
import { createAmbientAudioSession, type AmbientAudioSession } from "@/lib/audio/ambient-player";
import type { AmbientSoundId } from "@/lib/audio/ambient-sounds";
import { createPersistedJsonPreferenceStore } from "./persisted-json-preference-store";
import { isAmbientPlaybackStart } from "@/lib/analytics/timer-start";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";

/**
 * Phase 8C — Ambient becomes a single, module-level, application-wide
 * runtime rather than a per-page `useState`. This is the deliberate
 * consequence of one frozen product decision: Ambient audio must
 * continue across ordinary igniWatch SPA route navigation (selecting
 * Rain on `/ambient-sounds` and moving to `/stopwatch` must not stop
 * it). A plain component-scoped hook can't survive its own component
 * unmounting; a module-level store can, for the same reason
 * `use-alarm-audio-bridge.ts`'s singleton `AudioContext`/`alarmSession`
 * already does: ES module state is evaluated once and persists across
 * client-side navigation, with no React tree required to keep it
 * alive. `/ambient-sounds` (via this hook) is now a *view* onto that
 * shared runtime, not its owner — exactly the shape Phase 8C's own
 * instructions asked for.
 *
 * No root-mounted "AmbientRuntimeHost" component was added, unlike
 * Alarm's `AlarmRuntimeHost`. Alarm needs one because its audio bridge
 * is *reactive*: a separate due-reconciliation process decides who
 * should be ringing, and an always-mounted effect has to notice that
 * decision changing. Ambient has no analogous background decision-
 * maker — every transition here is the direct, synchronous result of
 * a user clicking a control — so there is no effect that needs to run
 * independently of any mounted component, and an empty host would be
 * unneeded abstraction (see CLAUDE.md's "avoid unnecessary
 * abstraction"). The module-level store and the lazily-created
 * `AmbientAudioSession` below are sufficient on their own.
 *
 * State is split into two genuinely different lifetimes, per the
 * frozen Phase 8C decisions:
 * - **Persisted preferences** (`AmbientPreferences` — selected sound,
 *   volume, muted): survive a hard reload, via the existing
 *   `createPersistedJsonPreferenceStore` factory (the same one Digital
 *   Focus Workspace geometry uses) — no competing storage mechanism.
 * - **Live status** (`idle`/`playing`/`paused`/`interrupted`): a
 *   second, deliberately *not* persisted, module-level
 *   `useSyncExternalStore`-compatible mirror. It survives ordinary SPA
 *   navigation (the module stays loaded) but is never written to
 *   storage and always starts `"idle"` on a fresh page load — the
 *   frozen "hard reload restores preferences, never playback" rule is
 *   structural here, not a runtime check: there is simply no code path
 *   that could persist or restore a status.
 */

const preferencesStore = createPersistedJsonPreferenceStore<AmbientPreferences>(
  AMBIENT_PREFERENCES_STORAGE_KEY,
  resolveAmbientPreferences,
  DEFAULT_AMBIENT_PREFERENCES,
);

let liveStatus: AmbientPlaybackStatus = "idle";
const liveStatusListeners = new Set<() => void>();

/** Exported alongside the other plain functions below specifically so this module's live/persisted split is directly unit-testable without rendering `useAmbientSound` itself — mirroring `use-alarm-audio-bridge.ts`'s identical "test the plain exports" rationale (see that file's own doc comment). */
export function getLiveStatusSnapshot(): AmbientPlaybackStatus {
  return liveStatus;
}

/** The persisted half of the same snapshot, for the same reason. */
export function getAmbientPreferencesSnapshot(): AmbientPreferences {
  return preferencesStore.getSnapshot();
}

function getLiveStatusServerSnapshot(): AmbientPlaybackStatus {
  return "idle";
}

function subscribeLiveStatus(listener: () => void): () => void {
  liveStatusListeners.add(listener);
  return () => liveStatusListeners.delete(listener);
}

function commitLiveStatus(next: AmbientPlaybackStatus): void {
  if (next === liveStatus) return;
  liveStatus = next;
  liveStatusListeners.forEach((listener) => listener());
}

/**
 * The one shared Ambient playback session for the whole application —
 * lazily constructed on first real need (never at module load, never
 * merely because a component rendered), exactly mirroring
 * `use-alarm-audio-bridge.ts`'s own `audioContext`/`alarmSession`
 * singleton discipline. `createAmbientAudioSession` itself (Phase 8B,
 * untouched) already guarantees at most one underlying
 * `HTMLAudioElement` per session; this module guarantees at most one
 * session for the entire app.
 */
let liveSession: AmbientAudioSession | null = null;

function getSession(): AmbientAudioSession {
  if (liveSession === null) {
    liveSession = createAmbientAudioSession(() => new Audio());
  }
  return liveSession;
}

/** Assembles the current combined view the pure `ambient-playback.ts` transition functions expect, from the two independent live sources above. */
function currentCombinedState(): AmbientPlaybackState {
  const preferences = preferencesStore.getSnapshot();
  return {
    selectedSoundId: preferences.soundId,
    volume: preferences.volume,
    muted: preferences.muted,
    status: liveStatus,
  };
}

/** Commits only the three fields that are ever persisted, and only when at least one actually changed — never on every call, per the "persist on change, not every render" performance requirement. */
function commitPreferencesIfChanged(current: AmbientPreferences, next: AmbientPlaybackState): void {
  if (next.selectedSoundId === current.soundId && next.volume === current.volume && next.muted === current.muted) {
    return;
  }
  preferencesStore.commit({ soundId: next.selectedSoundId, volume: next.volume, muted: next.muted });
}

export function selectSound(soundId: AmbientSoundId): void {
  const preferences = preferencesStore.getSnapshot();
  const current: AmbientPlaybackState = { selectedSoundId: preferences.soundId, volume: preferences.volume, muted: preferences.muted, status: liveStatus };
  const next = selectAmbientSound(current, soundId);
  commitPreferencesIfChanged(preferences, next);

  if (next.status === "playing") {
    const session = getSession();
    session.setVolume(next.volume);
    session.setMuted(next.muted);
    session.play(soundId);
  }
}

export function play(): void {
  const current = currentCombinedState();
  const next = playAmbientSound(current);
  // Owner analytics: starting playback from stopped (idle) counts. Resuming
  // after a pause, switching sounds, volume and alarm-interruption resumes don't.
  if (isAmbientPlaybackStart(current.status, next.status)) sendAnalyticsEvent({ tool: "ambient-sounds", kind: "action" });
  commitLiveStatus(next.status);

  if (next.status === "playing" && next.selectedSoundId !== null) {
    const session = getSession();
    session.setVolume(next.volume);
    session.setMuted(next.muted);
    session.play(next.selectedSoundId);
  }
}

export function pause(): void {
  const current = currentCombinedState();
  const next = pauseAmbientSound(current);
  commitLiveStatus(next.status);

  if (next.status === "paused") getSession().pause();
}

export function setVolume(volume: number): void {
  const preferences = preferencesStore.getSnapshot();
  const current: AmbientPlaybackState = { selectedSoundId: preferences.soundId, volume: preferences.volume, muted: preferences.muted, status: liveStatus };
  const next = setAmbientVolume(current, volume);
  commitPreferencesIfChanged(preferences, next);
  getSession().setVolume(next.volume);
}

export function setMuted(muted: boolean): void {
  const preferences = preferencesStore.getSnapshot();
  const current: AmbientPlaybackState = { selectedSoundId: preferences.soundId, volume: preferences.volume, muted: preferences.muted, status: liveStatus };
  const next = setAmbientMuted(current, muted);
  commitPreferencesIfChanged(preferences, next);
  getSession().setMuted(next.muted);
}

/** The future Alarm-interruption surface (Phase 8C still doesn't call this from Alarm — that's Phase 8D). Kept consistent with the live session exactly like `play`/`pause` above. */
export function beginInterruption(): void {
  const current = currentCombinedState();
  const next = beginAmbientInterruption(current);
  commitLiveStatus(next.status);

  if (next.status === "interrupted") getSession().pause();
}

export function endInterruption(): void {
  const current = currentCombinedState();
  const next = endAmbientInterruption(current);
  commitLiveStatus(next.status);

  if (next.status === "playing" && next.selectedSoundId !== null) {
    const session = getSession();
    session.setVolume(next.volume);
    session.setMuted(next.muted);
    session.play(next.selectedSoundId);
  }
}

export function useAmbientSound() {
  const [preferences] = preferencesStore.useStoredValue();
  const status = useSyncExternalStore(subscribeLiveStatus, getLiveStatusSnapshot, getLiveStatusServerSnapshot);

  return {
    selectedSoundId: preferences.soundId,
    status,
    volume: preferences.volume,
    muted: preferences.muted,
    effectiveVolume: resolveEffectiveVolume({ selectedSoundId: preferences.soundId, status, volume: preferences.volume, muted: preferences.muted }),
    selectSound,
    play,
    pause,
    setVolume,
    setMuted,
    beginInterruption,
    endInterruption,
  };
}
