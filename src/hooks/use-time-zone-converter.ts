"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { conversionSignature, createConversionTracker, type ConversionTracker } from "@/lib/analytics/conversion-tracker";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";
import { addTarget, moveTargetDown, moveTargetUp, removeTarget, type AddTargetResult } from "@/lib/timezone/converter-target";
import { createCitySource, LOCAL_SOURCE } from "@/lib/timezone/converter-source";
import { resolveWallTime, type WallTimeResolution } from "@/lib/timezone/wall-time";
import { addCalendarDays, calendarDateInZone, defaultWallTime, type CalendarDate } from "@/lib/timezone/default-wall-time";
import { resolveLocalTimeZone } from "@/lib/timezone/resolve-local-timezone";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import {
  converterHourFormatStore,
  converterSourceStore,
  converterTargetsStore,
  DEFAULT_DATE_TIME_INPUT,
  generateConverterTargetId,
  resolveSourceZone,
} from "@/lib/timezone/converter-initial-state";
import type { CityEntry } from "@/lib/timezone/city-directory";

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function formatIsoDate(date: CalendarDate): string {
  return `${String(date.year).padStart(4, "0")}-${pad2(date.month)}-${pad2(date.day)}`;
}

function parseIsoDate(iso: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

type DateTimeInput = { dateIso: string; hour: number | null; minute: number | null };

function computeDefaultDateTimeInput(zone: string): DateTimeInput {
  const parts = defaultWallTime(zone, Date.now());
  return { dateIso: formatIsoDate(parts), hour: parts.hour, minute: parts.minute };
}

/**
 * Owns Time Zone Converter state: the FROM source, up to
 * MAX_CONVERTER_TARGETS targets, the shared hour-format preference, and
 * the arbitrary date/time being converted. Every actual decision (can
 * this city be added, what does this wall time resolve to, is it
 * ambiguous) is delegated to the pure functions in `lib/timezone` —
 * nothing here recomputes or duplicates that logic.
 *
 * Deliberately does not tick: this tool converts one arbitrary,
 * user-chosen instant, not "now." Date/time input is intentionally never
 * persisted (see docs/ARCHITECTURE.md) — only source, targets, and hour
 * format survive a reload.
 *
 * **Phase 9G-A hydration fix.** `source`/`targets`/`hourFormat` previously
 * read `localStorage`/the browser's zone directly inside plain `useState`
 * lazy initializers — safe on the client alone, but this is a statically
 * generated route, so that initializer also ran once, server-side, at
 * build time (with no real `localStorage` and whatever zone the build
 * happened to run in), frozen into the static HTML forever. Confirmed by
 * human browser testing to produce a real, reproducible hydration
 * failure, both with and without a saved preference. All three now read
 * through `lib/timezone/converter-initial-state.ts`'s `useSyncExternalStore`
 * stores — the same deterministic-server-snapshot architecture
 * `use-world-clock.ts`'s own `locations`/`hourFormat` already use (Phase
 * 6D4.1) — so the server and the client's first/hydrating render agree
 * by construction. `dateTimeInput` has no persisted preference to
 * restore (it's deliberately never persisted) but has the identical
 * `Date.now()`-at-build-time problem; it uses the simpler deterministic-
 * default-then-restore pattern `ThemeProvider`/`use-completion-sound.ts`
 * already established, with `useLayoutEffect` (not `useEffect`) so the
 * real current-moment value is applied before the browser paints the
 * placeholder, avoiding a visible flash.
 */
export function useTimeZoneConverter() {
  const localTimeZone = resolveLocalTimeZone();

  const source = useSyncExternalStore(
    converterSourceStore.subscribe,
    converterSourceStore.getSnapshot,
    converterSourceStore.getServerSnapshot,
  );
  const targets = useSyncExternalStore(
    converterTargetsStore.subscribe,
    converterTargetsStore.getSnapshot,
    converterTargetsStore.getServerSnapshot,
  );
  const hourFormat = useSyncExternalStore(
    converterHourFormatStore.subscribe,
    converterHourFormatStore.getSnapshot,
    converterHourFormatStore.getServerSnapshot,
  );
  const [dateTimeInput, setDateTimeInput] = useState<DateTimeInput>(DEFAULT_DATE_TIME_INPUT);
  const [ambiguityChoiceIndex, setAmbiguityChoiceIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const resolvedSourceZone = resolveSourceZone(source, localTimeZone);

  // Runs once, on the client only, before paint — by this point `source`
  // above already reflects the real, restored value (useSyncExternalStore
  // resolves to the real client snapshot synchronously, before any effect
  // in this component runs), so `resolvedSourceZone` here is already
  // correct, satisfying "use the restored source zone when calculating
  // the initial time" without needing to sequence against any other
  // effect.
  useLayoutEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- mirrors ThemeProvider's/use-completion-sound's identical one-time client-only restoration; dateTimeInput is never persisted, so there is no write-back effect this could race.
    setDateTimeInput(computeDefaultDateTimeInput(resolvedSourceZone));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately once-only: a later resolvedSourceZone change (the user picking a different source) must not silently reset a date/time they're actively editing; setNow already exists for an explicit "reset to now" action.
  }, []);

  // Owner analytics: "conversion completed" (see lib/analytics/conversion-
  // tracker.ts). Every user-initiated input change calls markEdit; the
  // effect below feeds the settled result signature. The tracker lives in a
  // ref, so re-renders never count anything.
  const conversionTrackerRef = useRef<ConversionTracker | null>(null);
  const markEdit = useCallback(() => conversionTrackerRef.current?.markUserEdit(), []);

  const selectLocalSource = useCallback(() => {
    markEdit();
    converterSourceStore.commit(LOCAL_SOURCE);
    setAmbiguityChoiceIndex(null);
    setAnnouncement("Source set to Local");
  }, [markEdit, setAmbiguityChoiceIndex, setAnnouncement]);

  const selectCitySource = useCallback(
    (entry: CityEntry) => {
      markEdit();
      converterSourceStore.commit(createCitySource(entry));
      setAmbiguityChoiceIndex(null);
      setAnnouncement(`Source set to ${entry.city}`);
    },
    [markEdit, setAmbiguityChoiceIndex, setAnnouncement],
  );

  const setDateIso = useCallback(
    (dateIso: string) => {
      markEdit();
      setDateTimeInput((current) => ({ ...current, dateIso }));
      setAmbiguityChoiceIndex(null);
    },
    [markEdit, setDateTimeInput, setAmbiguityChoiceIndex],
  );

  const setHour = useCallback(
    (hour: number | null) => {
      markEdit();
      setDateTimeInput((current) => ({ ...current, hour }));
      setAmbiguityChoiceIndex(null);
    },
    [markEdit, setDateTimeInput, setAmbiguityChoiceIndex],
  );

  const setMinute = useCallback(
    (minute: number | null) => {
      markEdit();
      setDateTimeInput((current) => ({ ...current, minute }));
      setAmbiguityChoiceIndex(null);
    },
    [markEdit, setDateTimeInput, setAmbiguityChoiceIndex],
  );

  const setToday = useCallback(() => {
    markEdit();
    const today = calendarDateInZone(resolvedSourceZone, Date.now());
    setDateTimeInput((current) => ({ ...current, dateIso: formatIsoDate(today) }));
    setAmbiguityChoiceIndex(null);
  }, [markEdit, resolvedSourceZone, setDateTimeInput, setAmbiguityChoiceIndex]);

  const setTomorrow = useCallback(() => {
    markEdit();
    const tomorrow = addCalendarDays(calendarDateInZone(resolvedSourceZone, Date.now()), 1);
    setDateTimeInput((current) => ({ ...current, dateIso: formatIsoDate(tomorrow) }));
    setAmbiguityChoiceIndex(null);
  }, [markEdit, resolvedSourceZone, setDateTimeInput, setAmbiguityChoiceIndex]);

  const setNow = useCallback(() => {
    markEdit();
    setDateTimeInput(computeDefaultDateTimeInput(resolvedSourceZone));
    setAmbiguityChoiceIndex(null);
  }, [markEdit, resolvedSourceZone, setDateTimeInput, setAmbiguityChoiceIndex]);

  const chooseAmbiguousCandidate = useCallback(
    (index: number) => {
      markEdit();
      setAmbiguityChoiceIndex(index);
      setAnnouncement("Occurrence selected");
    },
    [markEdit, setAmbiguityChoiceIndex, setAnnouncement],
  );

  const addTargetCity = useCallback(
    (entry: CityEntry): AddTargetResult => {
      const result = addTarget(targets, entry, generateConverterTargetId());
      if (result.ok) {
        markEdit();
        converterTargetsStore.commit(result.targets);
        setAnnouncement(`${entry.city} added`);
      }
      return result;
    },
    [markEdit, targets, setAnnouncement],
  );

  const removeTargetCity = useCallback(
    (id: string) => {
      const removed = targets.find((target) => target.id === id);
      converterTargetsStore.commit(removeTarget(targets, id));
      if (removed) setAnnouncement(`${removed.city} removed`);
    },
    [targets, setAnnouncement],
  );

  const moveTargetCityUp = useCallback(
    (id: string) => {
      const moved = targets.find((target) => target.id === id);
      converterTargetsStore.commit(moveTargetUp(targets, id));
      if (moved) setAnnouncement(`${moved.city} moved up`);
    },
    [targets, setAnnouncement],
  );

  const moveTargetCityDown = useCallback(
    (id: string) => {
      const moved = targets.find((target) => target.id === id);
      converterTargetsStore.commit(moveTargetDown(targets, id));
      if (moved) setAnnouncement(`${moved.city} moved down`);
    },
    [targets, setAnnouncement],
  );

  const setHourFormat = useCallback(
    (format: HourFormat) => {
      converterHourFormatStore.commit(format);
      setAnnouncement(format === "12" ? "12-hour format selected" : "24-hour format selected");
    },
    [setAnnouncement],
  );

  const parsedDate = parseIsoDate(dateTimeInput.dateIso);
  const isComplete = parsedDate !== null && dateTimeInput.hour !== null && dateTimeInput.minute !== null;

  const resolution: WallTimeResolution | null =
    isComplete && parsedDate
      ? resolveWallTime(
          { year: parsedDate.year, month: parsedDate.month, day: parsedDate.day, hour: dateTimeInput.hour!, minute: dateTimeInput.minute! },
          resolvedSourceZone,
        )
      : null;

  const resolvedInstant: { instant: number; offsetMinutes: number } | null =
    resolution?.status === "exact"
      ? { instant: resolution.instant, offsetMinutes: resolution.offsetMinutes }
      : resolution?.status === "ambiguous" && ambiguityChoiceIndex !== null
        ? (resolution.candidates[ambiguityChoiceIndex] ?? null)
        : null;

  // Feed the settled result to the conversion tracker. Depends only on the
  // signature string, so ordinary re-renders don't run it.
  const conversionKey = conversionSignature(resolvedSourceZone, resolvedInstant?.instant ?? null, targets.length);
  useEffect(() => {
    conversionTrackerRef.current ??= createConversionTracker({
      onComplete: () => sendAnalyticsEvent({ tool: "time-zone-converter", kind: "action" }),
    });
    return () => conversionTrackerRef.current?.dispose();
  }, []);
  useEffect(() => {
    conversionTrackerRef.current?.update(conversionKey);
  }, [conversionKey]);

  const applyNonexistentCorrection = useCallback(() => {
    if (resolution?.status !== "nonexistent") return;
    const { skippedTo } = resolution;
    setDateTimeInput({
      dateIso: formatIsoDate({ year: skippedTo.year, month: skippedTo.month, day: skippedTo.day }),
      hour: skippedTo.hour,
      minute: skippedTo.minute,
    });
    setAmbiguityChoiceIndex(null);
    setAnnouncement("Adjusted to the next valid time");
    conversionTrackerRef.current?.markUserEdit();
  }, [resolution, setDateTimeInput, setAmbiguityChoiceIndex, setAnnouncement]);

  return {
    localTimeZone,
    source,
    resolvedSourceZone,
    selectLocalSource,
    selectCitySource,
    targets,
    addTargetCity,
    removeTargetCity,
    moveTargetCityUp,
    moveTargetCityDown,
    hourFormat,
    setHourFormat,
    dateIso: dateTimeInput.dateIso,
    hour: dateTimeInput.hour,
    minute: dateTimeInput.minute,
    setDateIso,
    setHour,
    setMinute,
    setToday,
    setTomorrow,
    setNow,
    isComplete,
    resolution,
    ambiguityChoiceIndex,
    chooseAmbiguousCandidate,
    applyNonexistentCorrection,
    resolvedInstant,
    announcement,
  };
}
