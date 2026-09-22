"use client";

import {
  DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG,
  DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL,
  resolveStoredWorkspaceState,
  type StopwatchWorkspaceState,
} from "@/lib/workspace/workspace-geometry";
import { createPersistedJsonPreferenceStore } from "./persisted-json-preference-store";

export const STOPWATCH_WORKSPACE_DIGITAL_STORAGE_KEY = "igniwatch-stopwatch-workspace-digital";
export const STOPWATCH_WORKSPACE_ANALOG_STORAGE_KEY = "igniwatch-stopwatch-workspace-analog";

/**
 * Two independent stores — Digital and Analog Stopwatch workspace
 * geometry/lock state never share a key, so a change to one can never
 * overwrite the other (see docs/ARCHITECTURE.md, Phase 6F2 — the same
 * "independent per display mode" reasoning Phase 6E already applied to
 * `AnalogFace`/`AnalogAccent`, extended here to workspace geometry, since
 * a widget shape/position a user chose for the wide Digital numerals has
 * no reason to make sense for the circular Analog dial and vice versa).
 * One structured key per mode (`{ geometry, locked }` together) rather
 * than four separate keys — geometry and lock are two facets of the same
 * "how this mode's workspace is currently arranged" concept, so keeping
 * them as one persisted object avoids scattering closely-related state
 * across needlessly many stores for no isolation benefit (the isolation
 * that actually matters — Digital vs. Analog, and Stopwatch vs. any
 * future tool — is exactly what the two independent keys already give).
 *
 * Both stores are built on `createPersistedJsonPreferenceStore` (Phase
 * 6F2) — the identical hydration-safe `useSyncExternalStore` contract
 * every Phase 6E preference already uses: deterministic server snapshot
 * (unconditionally the technical-default state, never computed from a
 * real viewport), lazy real-value restore post-mount, explicit-write-
 * only persistence (committed exactly once per gesture, from
 * `WorkspaceWidget`'s `onWorkspaceChange`, on `pointerup`/`pointercancel`
 * — never during a live drag/resize). `useStopwatchDigitalWorkspace` is
 * wired into `/stopwatch`'s Digital Focus Workspace (Phase 6F3, human-
 * approved). `useStopwatchAnalogWorkspace` is wired into the Analog
 * Focus Workspace (Phase 6F4, human-approved) via a second, independent
 * `WorkspaceWidget` instance in
 * `stopwatch-app.tsx` — its own storage key, its own lock state,
 * completely isolated from Digital's, so switching Digital → Analog →
 * Digital always restores each mode's own remembered position/size.
 */
const stopwatchWorkspaceDigitalStore = createPersistedJsonPreferenceStore<StopwatchWorkspaceState>(
  STOPWATCH_WORKSPACE_DIGITAL_STORAGE_KEY,
  (raw) => resolveStoredWorkspaceState(raw, DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL),
  DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL,
);

const stopwatchWorkspaceAnalogStore = createPersistedJsonPreferenceStore<StopwatchWorkspaceState>(
  STOPWATCH_WORKSPACE_ANALOG_STORAGE_KEY,
  (raw) => resolveStoredWorkspaceState(raw, DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG),
  DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG,
);

// Exported for the same reason the store objects themselves are exported
// throughout Phase 6E's analog preference hooks: a legitimate, non-DOM
// testable surface (server snapshot, independence, commit behaviour),
// not private implementation exported merely for testing convenience.
export { stopwatchWorkspaceAnalogStore, stopwatchWorkspaceDigitalStore };

export function useStopwatchDigitalWorkspace() {
  const [workspace, setWorkspace] = stopwatchWorkspaceDigitalStore.useStoredValue();
  return { workspace, setWorkspace };
}

export function useStopwatchAnalogWorkspace() {
  const [workspace, setWorkspace] = stopwatchWorkspaceAnalogStore.useStoredValue();
  return { workspace, setWorkspace };
}
