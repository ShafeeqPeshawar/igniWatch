"use client";

import { useCallback, useState } from "react";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";

export type StopwatchDisplayMode = "digital" | "analog";

const DISPLAY_MODE_STORAGE_KEY = "igniwatch-stopwatch-display-mode";

/**
 * Digital is the safe fallback for anything that isn't exactly the
 * literal "analog" — missing, malformed, or unrecognized values all
 * resolve the same way, matching the single-branch fallback convention
 * `resolveStoredAutoStart` (lib/timing/pomodoro.ts) already established
 * for a comparable two-value preference: pure, no React, unit tested
 * directly (see use-stopwatch-display-mode.test.ts).
 */
export function resolveStoredDisplayMode(raw: string | null): StopwatchDisplayMode {
  return raw === "analog" ? "analog" : "digital";
}

function readInitialDisplayMode(): StopwatchDisplayMode {
  return resolveStoredDisplayMode(safeGetItem(DISPLAY_MODE_STORAGE_KEY));
}

/**
 * A display preference, not stopwatch state — deliberately not part of
 * useStopwatch/stopwatch.ts, which have no concept of how their elapsed
 * time is visualized (see docs/ARCHITECTURE.md). Only one analog face
 * exists (Precision), so this stores a mode, not a face id — a face
 * catalog is explicitly out of scope until Phase 6E.
 *
 * Reads `localStorage` synchronously in the `useState` initializer,
 * matching every other persisted preference in this app (World Clock's
 * locations/hour format, the Time Zone Converter's source/targets) rather
 * than deferring the read to an effect. An effect-based read would itself
 * cause a visible flash from the default mode to the stored one
 * immediately after mount — a more disruptive version of the same
 * flash-of-wrong-value problem this pattern already accepts elsewhere,
 * and more jarring here, since the *entire* hero display's shape changes
 * between modes, not just a digit style.
 */
export function useStopwatchDisplayMode() {
  const [mode, setModeState] = useState<StopwatchDisplayMode>(readInitialDisplayMode);

  const setMode = useCallback((next: StopwatchDisplayMode) => {
    setModeState(next);
    safeSetItem(DISPLAY_MODE_STORAGE_KEY, next);
  }, []);

  return { mode, setMode };
}
