"use client";

import { useCallback, useSyncExternalStore } from "react";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";

/** "minimalist": large digits only — no sweep ring, no dial. */
export type StopwatchDisplayMode = "digital" | "analog" | "minimalist";

const DISPLAY_MODE_STORAGE_KEY = "igniwatch-stopwatch-display-mode";

/**
 * Digital is the safe fallback for anything that isn't exactly one of
 * the other literal values — missing, malformed, or unrecognized values
 * all resolve the same way, matching the single-branch fallback
 * convention `resolveStoredAutoStart` (lib/timing/pomodoro.ts) already
 * established: pure, no React, unit tested directly (see
 * use-stopwatch-display-mode.test.ts).
 */
export function resolveStoredDisplayMode(raw: string | null): StopwatchDisplayMode {
  if (raw === "analog") return "analog";
  if (raw === "minimalist") return "minimalist";
  return "digital";
}

/**
 * **Phase 6D3.1 hydration fix.** This hook previously read `localStorage`
 * synchronously in a `useState` initializer, matching every other
 * persisted preference in this app at the time. That pattern was
 * empirically found to cause a real React hydration failure: the server
 * (no `window`) always renders the `"digital"` default, but a returning
 * client with a stored `"analog"` value computed a *different* result on
 * its very first render — before hydration reconciliation runs —
 * producing mismatched `DisplayModeToggle`/`AnalogStopwatchDisplay`
 * markup and a hard React error, not a cosmetic flash.
 *
 * A first attempt fixed this with a mount-only `useEffect` that called
 * `setState` to restore the stored value — the "likely direction" this
 * class of bug is usually solved with — but this project's own
 * `react-hooks/set-state-in-effect` lint rule (part of the React
 * Compiler's rule set already enabled here) rejects exactly that pattern
 * as an anti-pattern: calling `setState` synchronously in an effect body
 * causes an avoidable extra render, and React's own guidance is to model
 * "state that can only be known on the client" as an external store
 * instead. This codebase already has the sanctioned tool for that —
 * `useSyncExternalStore`, the same primitive `clock-store.ts`'s
 * `sharedClockStore`/`wallClockStore` already use throughout this app —
 * so the preference itself is modeled as a tiny external store here
 * rather than component state seeded from an effect.
 *
 * `getServerSnapshot` always returns the deterministic `"digital"`
 * default; `getSnapshot` reads the real stored value, lazily cached in
 * module scope after the first real read (never re-reading `localStorage`
 * on every render). React calls `getServerSnapshot` for both the SSR pass
 * and the client's first/hydrating render — guaranteeing they match by
 * construction — then re-checks `getSnapshot` immediately after mount and
 * re-renders if it differs, which is what safely restores a stored
 * `"analog"` preference without any manual effect. Restoration only ever
 * *reads*: nothing in `getSnapshot` calls `safeSetItem`, so restoring a
 * stored `"analog"` value can never overwrite it back to `"digital"` —
 * only `setMode` (user interaction only, e.g. the toggle's `onClick`)
 * ever writes to storage.
 *
 * A display preference, not stopwatch state — deliberately not part of
 * useStopwatch/stopwatch.ts, which have no concept of how their elapsed
 * time is visualized (see docs/ARCHITECTURE.md). Only one analog face
 * exists (Precision), so this stores a mode, not a face id — a face
 * catalog is explicitly out of scope until Phase 6E.
 *
 * A user with a stored `"analog"` preference now briefly sees the
 * deterministic Digital render before the store's own mount-time re-check
 * restores Analog — an accepted, intentional trade-off for correctness;
 * no skeleton/opacity/hidden-content trick was added to mask it.
 */
const listeners = new Set<() => void>();
let cachedMode: StopwatchDisplayMode | null = null;

function getSnapshot(): StopwatchDisplayMode {
  if (cachedMode === null) {
    cachedMode = resolveStoredDisplayMode(safeGetItem(DISPLAY_MODE_STORAGE_KEY));
  }
  return cachedMode;
}

function getServerSnapshot(): StopwatchDisplayMode {
  return "digital";
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function writeMode(next: StopwatchDisplayMode): void {
  cachedMode = next;
  safeSetItem(DISPLAY_MODE_STORAGE_KEY, next);
  listeners.forEach((listener) => listener());
}

export function useStopwatchDisplayMode() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setMode = useCallback((next: StopwatchDisplayMode) => writeMode(next), []);

  return { mode, setMode };
}
