"use client";

import { useCallback, useSyncExternalStore } from "react";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";

export type WorldClockDisplayMode = "digital" | "analog";

const DISPLAY_MODE_STORAGE_KEY = "igniwatch-world-clock-display-mode";

/**
 * Digital is the safe fallback for anything that isn't exactly the
 * literal "analog" — missing, malformed, or unrecognized values all
 * resolve the same way, matching `resolveStoredDisplayMode`
 * (`use-stopwatch-display-mode.ts`)'s identical single-branch fallback
 * shape: pure, no React, unit tested directly.
 */
export function resolveStoredWorldClockDisplayMode(raw: string | null): WorldClockDisplayMode {
  return raw === "analog" ? "analog" : "digital";
}

/**
 * A World Clock Local-hero display preference — deliberately a separate
 * key/store from the Stopwatch's own `igniwatch-stopwatch-display-mode`
 * (`use-stopwatch-display-mode.ts`), even though the shape is identical:
 * the two preferences are independent product settings for independent
 * tools, the same reasoning that already kept the Converter's source/
 * target model from reusing World Clock's `SavedLocation`. Entirely
 * independent from `useWorldClock` — it has no knowledge of saved
 * locations, hour format, the Local timezone, or the clock's timing
 * source, and changing it can't affect any of them.
 *
 * **Phase 6D3.1 hydration fix** — see `use-stopwatch-display-mode.ts` for
 * the full reasoning behind this exact shape (this hook was built from
 * that one and carried the identical defect, empirically confirmed on
 * `/stopwatch` before either hook was corrected). In short: the
 * preference is modeled as a tiny external store consumed via
 * `useSyncExternalStore` — the same primitive `clock-store.ts`'s
 * `sharedClockStore`/`wallClockStore` already use throughout this app,
 * and the pattern this project's own `react-hooks/set-state-in-effect`
 * lint rule steers toward for "state that can only be known on the
 * client" — rather than a `useState` initializer or a mount effect that
 * calls `setState`, both of which either mismatch the server render or
 * trip that lint rule. `getServerSnapshot` always returns the
 * deterministic `"digital"` default, so server and first-client-render
 * match by construction; `getSnapshot` (module-cached after its first
 * real read) supplies the true stored value once React re-checks after
 * mount. Restoration only ever reads — nothing here calls `safeSetItem`
 * except `setMode` itself, called only from explicit user interaction —
 * so a stored `"analog"` preference can never be silently overwritten
 * back to `"digital"` during restoration.
 *
 * Deliberately **not** shared with the Stopwatch's identically-shaped
 * store: two small, independent, self-contained implementations are
 * simpler to reason about for exactly two consumers than a premature
 * generic "persisted preference" abstraction would be.
 */
const listeners = new Set<() => void>();
let cachedMode: WorldClockDisplayMode | null = null;

function getSnapshot(): WorldClockDisplayMode {
  if (cachedMode === null) {
    cachedMode = resolveStoredWorldClockDisplayMode(safeGetItem(DISPLAY_MODE_STORAGE_KEY));
  }
  return cachedMode;
}

function getServerSnapshot(): WorldClockDisplayMode {
  return "digital";
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function writeMode(next: WorldClockDisplayMode): void {
  cachedMode = next;
  safeSetItem(DISPLAY_MODE_STORAGE_KEY, next);
  listeners.forEach((listener) => listener());
}

export function useWorldClockDisplayMode() {
  const mode = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const setMode = useCallback((next: WorldClockDisplayMode) => writeMode(next), []);

  return { mode, setMode };
}
