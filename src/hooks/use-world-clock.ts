"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  addLocation,
  moveLocationDown,
  moveLocationUp,
  removeLocation,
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

// Distinguishes "nothing stored yet" (seed the approved examples) from "a
// value is stored" (respected exactly, including a deliberately empty
// list) — see resolveInitialLocations in lib/timezone/saved-location.ts.
// The browser's actual local zone is used for the first-visit filter, but
// is never itself persisted (see readLocalTimeZone below).
function readInitialLocations(): SavedLocation[] {
  return resolveInitialLocations(safeGetItem(LOCATIONS_STORAGE_KEY), resolveLocalTimeZone(), generateLocationId);
}

function readInitialHourFormat(): HourFormat {
  return resolveStoredHourFormat(safeGetItem(HOUR_FORMAT_STORAGE_KEY));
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

  const [locations, setLocations] = useState<SavedLocation[]>(readInitialLocations);
  const [hourFormat, setHourFormatState] = useState<HourFormat>(readInitialHourFormat);
  const [announcement, setAnnouncement] = useState("");

  useEffect(() => {
    safeSetItem(LOCATIONS_STORAGE_KEY, serializeLocations(locations));
  }, [locations]);

  useEffect(() => {
    safeSetItem(HOUR_FORMAT_STORAGE_KEY, hourFormat);
  }, [hourFormat]);

  const addCity = useCallback(
    (entry: CityEntry): AddLocationResult => {
      const result = addLocation(locations, entry, generateLocationId());
      if (result.ok) {
        setLocations(result.locations);
        setAnnouncement(`${entry.city} added`);
      }
      return result;
    },
    [locations],
  );

  const removeCity = useCallback(
    (id: string) => {
      const target = locations.find((location) => location.id === id);
      setLocations((current) => removeLocation(current, id));
      if (target) setAnnouncement(`${target.city} removed`);
    },
    [locations],
  );

  const moveCityUp = useCallback(
    (id: string) => {
      const target = locations.find((location) => location.id === id);
      setLocations((current) => moveLocationUp(current, id));
      if (target) setAnnouncement(`${target.city} moved up`);
    },
    [locations],
  );

  const moveCityDown = useCallback(
    (id: string) => {
      const target = locations.find((location) => location.id === id);
      setLocations((current) => moveLocationDown(current, id));
      if (target) setAnnouncement(`${target.city} moved down`);
    },
    [locations],
  );

  const setHourFormat = useCallback((format: HourFormat) => {
    setHourFormatState(format);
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
    announcement,
  };
}
