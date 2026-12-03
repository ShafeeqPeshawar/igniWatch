"use client";

import { useCallback, useState, useSyncExternalStore } from "react";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";
import {
  addLocation,
  moveLocationDown,
  moveLocationTo,
  moveLocationUp,
  removeLocation,
  resolveExampleLocations,
  resolveInitialLocations,
  serializeLocations,
  type AddLocationResult,
  type SavedLocation,
} from "@/lib/timezone/saved-location";
import { resolveLocalTimeZone } from "@/lib/timezone/resolve-local-timezone";
import { resolveStoredHourFormat, type HourFormat } from "@/lib/timezone/timezone-format";
import type { CityEntry } from "@/lib/timezone/city-directory";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";
import { serverClockSnapshot, wallClockStore } from "@/lib/timing/clock-store";

const LOCATIONS_STORAGE_KEY = "igniwatch-world-clock-locations";
const HOUR_FORMAT_STORAGE_KEY = "igniwatch-world-clock-hour-format";

function generateLocationId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `loc-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/**
 * **Phase 6D4.1 hydration fix.** `locations` and `hourFormat` previously
 * read `localStorage` synchronously in a `useState` initializer — the
 * exact pattern that caused the Stopwatch's own empirically-confirmed
 * hydration failure (Phase 6D3.1) — and this one was independently
 * confirmed to fire for real on `/world-clock`: a visitor whose stored
 * location list had diverged from the server's null-triggered example
 * seed produced a different `LocationRow` count between server and
 * client, and React reported a hard hydration error, not a flash.
 *
 * Both preferences are now modeled as tiny external stores, consumed via
 * `useSyncExternalStore` — the same primitive `use-stopwatch-display-
 * mode.ts`/`use-world-clock-display-mode.ts` already use, and the pattern
 * this project's `react-hooks/set-state-in-effect` lint rule steers
 * toward for "state that can only be known on the client" over a mount
 * effect that calls `setState`.
 *
 * The one genuine complication `locations` adds over a simple two-value
 * toggle: its own "default" (the first-visit example set) is *not*
 * itself environment-independent — `resolveExampleLocations` excludes
 * whichever example shares the visitor's detected Local zone, and
 * `resolveLocalTimeZone()` can legitimately differ between the server's
 * runtime and a real visitor's browser. So the deterministic SSR/first-
 * render snapshot below (`DEFAULT_LOCATIONS`) is computed once, at module
 * load, with a fixed, inert placeholder zone (`"UTC"`, which never
 * matches any of the three example cities, so nothing gets excluded) and
 * fixed, non-random ids — genuinely identical on every environment and
 * every call, which `useSyncExternalStore` requires of `getServerSnapshot`.
 * The *real*, zone-aware exclusion only ever runs in the post-mount
 * restore step below, exactly mirroring how the real stored preference
 * itself only restores post-mount. Likewise, `hourFormat`'s real default
 * (`resolveDefaultHourFormat`, based on the browser/OS locale) is
 * environment-dependent for the identical reason — confirmed empirically
 * in this session's own Node runtime returning a different `hour12` value
 * than a typical browser default would — so its deterministic snapshot
 * uses a fixed literal (`"24"`) instead, with the real locale-based
 * default restored the same way, post-mount, only when nothing is stored.
 *
 * Restoration only ever *reads* — neither store's `getSnapshot` calls
 * `safeSetItem` — so a user's real stored locations/hour-format can never
 * be silently overwritten by the deterministic default during
 * restoration. Only explicit mutations (`addCity`/`removeCity`/
 * `moveCityUp`/`moveCityDown`/`setHourFormat`) ever write to storage —
 * there is no longer an unconditional "persist on every state change"
 * effect, which is what made the old pattern actively dangerous here (an
 * effect keyed on `[locations]` fires on the very first commit too,
 * meaning it would have written the deterministic default over a user's
 * real stored locations the instant the page mounted, before restoration
 * even had a chance to run — a real data-loss risk this design avoids by
 * construction, not by care at each call site).
 */
let seedIdCounter = 0;
const DEFAULT_LOCATIONS: SavedLocation[] = resolveExampleLocations("UTC", () => `seed-${seedIdCounter++}`);
const DEFAULT_HOUR_FORMAT: HourFormat = "24";

let cachedLocations: SavedLocation[] | null = null;
const locationListeners = new Set<() => void>();

function getLocationsSnapshot(): SavedLocation[] {
  if (cachedLocations === null) {
    cachedLocations = resolveInitialLocations(safeGetItem(LOCATIONS_STORAGE_KEY), resolveLocalTimeZone(), generateLocationId);
  }
  return cachedLocations;
}

function getLocationsServerSnapshot(): SavedLocation[] {
  return DEFAULT_LOCATIONS;
}

function subscribeLocations(listener: () => void): () => void {
  locationListeners.add(listener);
  return () => locationListeners.delete(listener);
}

function commitLocations(next: SavedLocation[]): void {
  cachedLocations = next;
  safeSetItem(LOCATIONS_STORAGE_KEY, serializeLocations(next));
  locationListeners.forEach((listener) => listener());
}

let cachedHourFormat: HourFormat | null = null;
const hourFormatListeners = new Set<() => void>();

function getHourFormatSnapshot(): HourFormat {
  if (cachedHourFormat === null) {
    cachedHourFormat = resolveStoredHourFormat(safeGetItem(HOUR_FORMAT_STORAGE_KEY));
  }
  return cachedHourFormat;
}

function getHourFormatServerSnapshot(): HourFormat {
  return DEFAULT_HOUR_FORMAT;
}

function subscribeHourFormat(listener: () => void): () => void {
  hourFormatListeners.add(listener);
  return () => hourFormatListeners.delete(listener);
}

function commitHourFormat(next: HourFormat): void {
  cachedHourFormat = next;
  safeSetItem(HOUR_FORMAT_STORAGE_KEY, next);
  hourFormatListeners.forEach((listener) => listener());
}

/**
 * Owns World Clock state: saved locations, hour-format preference, and the
 * live wall-clock timestamp. Delegates every actual decision to the pure,
 * unit-tested functions in lib/timezone — this hook is thin composition,
 * matching the rest of the codebase's hook/domain split (see
 * docs/ARCHITECTURE.md).
 *
 * The Local time zone is deliberately *not* React state: it's read fresh
 * from the browser on every render (resolveLocalTimeZone is cheap — a
 * couple of Intl calls) rather than cached, so a page left open across an
 * OS timezone change resolves correctly on the next render without any
 * polling — see docs/ARCHITECTURE.md, World Clock foundation.
 */
export function useWorldClock() {
  const now = useSyncExternalStore(wallClockStore.subscribe, wallClockStore.getSnapshot, serverClockSnapshot);
  const localTimeZone = resolveLocalTimeZone();

  const locations = useSyncExternalStore(subscribeLocations, getLocationsSnapshot, getLocationsServerSnapshot);
  const hourFormat = useSyncExternalStore(subscribeHourFormat, getHourFormatSnapshot, getHourFormatServerSnapshot);
  const [announcement, setAnnouncement] = useState("");

  const addCity = useCallback(
    (entry: CityEntry): AddLocationResult => {
      const result = addLocation(locations, entry, generateLocationId());
      if (result.ok) {
        commitLocations(result.locations);
        setAnnouncement(`${entry.city} added`);
        // Owner analytics: one action per city actually added (duplicates and a full list are refused above).
        sendAnalyticsEvent({ tool: "world-clock", kind: "action" });
      }
      return result;
    },
    [locations],
  );

  const removeCity = useCallback(
    (id: string) => {
      const target = locations.find((location) => location.id === id);
      commitLocations(removeLocation(locations, id));
      if (target) setAnnouncement(`${target.city} removed`);
    },
    [locations],
  );

  const moveCityUp = useCallback(
    (id: string) => {
      const target = locations.find((location) => location.id === id);
      commitLocations(moveLocationUp(locations, id));
      if (target) setAnnouncement(`${target.city} moved up`);
    },
    [locations],
  );

  const moveCityDown = useCallback(
    (id: string) => {
      const target = locations.find((location) => location.id === id);
      commitLocations(moveLocationDown(locations, id));
      if (target) setAnnouncement(`${target.city} moved down`);
    },
    [locations],
  );

  // Drag-and-drop: the same commit (state + localStorage) as the arrows.
  const moveCityTo = useCallback(
    (id: string, toIndex: number) => {
      const target = locations.find((location) => location.id === id);
      const next = moveLocationTo(locations, id, toIndex);
      if (next.every((location, i) => location === locations[i])) return;
      commitLocations(next);
      const position = next.findIndex((location) => location.id === id) + 1;
      if (target) setAnnouncement(`${target.city} moved to position ${position} of ${next.length}`);
    },
    [locations],
  );

  const setHourFormat = useCallback((format: HourFormat) => {
    commitHourFormat(format);
    setAnnouncement(format === "12" ? "12-hour format selected" : "24-hour format selected");
  }, []);

  return {
    now,
    localTimeZone,
    locations,
    hourFormat,
    setHourFormat,
    addCity,
    removeCity,
    moveCityUp,
    moveCityDown,
    moveCityTo,
    announcement,
  };
}
