"use client";

import { useCallback, useEffect, useState } from "react";
import {
  addTarget,
  moveTargetDown,
  moveTargetUp,
  removeTarget,
  resolveInitialTargets,
  serializeTargets,
  type AddTargetResult,
  type ConverterTarget,
} from "@/lib/timezone/converter-target";
import {
  LOCAL_SOURCE,
  createCitySource,
  resolveStoredSource,
  serializeSource,
  type ConverterSource,
} from "@/lib/timezone/converter-source";
import { resolveWallTime, type WallTimeResolution } from "@/lib/timezone/wall-time";
import { addCalendarDays, calendarDateInZone, defaultWallTime, type CalendarDate } from "@/lib/timezone/default-wall-time";
import { resolveLocalTimeZone } from "@/lib/timezone/resolve-local-timezone";
import { resolveStoredHourFormat, type HourFormat } from "@/lib/timezone/timezone-format";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";
import type { CityEntry } from "@/lib/timezone/city-directory";

const SOURCE_STORAGE_KEY = "igniwatch-converter-source";
const TARGETS_STORAGE_KEY = "igniwatch-converter-targets";
// Deliberately the same key World Clock already uses — one sitewide
// 12/24-hour preference, not a second converter-specific one. See
// docs/ARCHITECTURE.md.
const HOUR_FORMAT_STORAGE_KEY = "igniwatch-world-clock-hour-format";

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function resolveSourceZone(source: ConverterSource, localTimeZone: string): string {
  return source.kind === "local" ? localTimeZone : source.timeZone;
}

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

function readInitialSource(): ConverterSource {
  return resolveStoredSource(safeGetItem(SOURCE_STORAGE_KEY));
}

function readInitialHourFormat(): HourFormat {
  return resolveStoredHourFormat(safeGetItem(HOUR_FORMAT_STORAGE_KEY));
}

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
 */
export function useTimeZoneConverter() {
  const localTimeZone = resolveLocalTimeZone();

  const [source, setSourceState] = useState<ConverterSource>(readInitialSource);
  const [targets, setTargets] = useState<ConverterTarget[]>(() =>
    resolveInitialTargets(
      safeGetItem(TARGETS_STORAGE_KEY),
      resolveSourceZone(readInitialSource(), resolveLocalTimeZone()),
      generateId,
    ),
  );
  const [hourFormat, setHourFormatState] = useState<HourFormat>(readInitialHourFormat);
  const [dateTimeInput, setDateTimeInput] = useState<DateTimeInput>(() =>
    computeDefaultDateTimeInput(resolveSourceZone(readInitialSource(), resolveLocalTimeZone())),
  );
  const [ambiguityChoiceIndex, setAmbiguityChoiceIndex] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const resolvedSourceZone = resolveSourceZone(source, localTimeZone);

  useEffect(() => {
    safeSetItem(SOURCE_STORAGE_KEY, serializeSource(source));
  }, [source]);

  useEffect(() => {
    safeSetItem(TARGETS_STORAGE_KEY, serializeTargets(targets));
  }, [targets]);

  useEffect(() => {
    safeSetItem(HOUR_FORMAT_STORAGE_KEY, hourFormat);
  }, [hourFormat]);

  const selectLocalSource = useCallback(() => {
    setSourceState(LOCAL_SOURCE);
    setAmbiguityChoiceIndex(null);
    setAnnouncement("Source set to Local");
  }, [setSourceState, setAmbiguityChoiceIndex, setAnnouncement]);

  const selectCitySource = useCallback(
    (entry: CityEntry) => {
      setSourceState(createCitySource(entry));
      setAmbiguityChoiceIndex(null);
      setAnnouncement(`Source set to ${entry.city}`);
    },
    [setSourceState, setAmbiguityChoiceIndex, setAnnouncement],
  );

  const setDateIso = useCallback(
    (dateIso: string) => {
      setDateTimeInput((current) => ({ ...current, dateIso }));
      setAmbiguityChoiceIndex(null);
    },
    [setDateTimeInput, setAmbiguityChoiceIndex],
  );

  const setHour = useCallback(
    (hour: number | null) => {
      setDateTimeInput((current) => ({ ...current, hour }));
      setAmbiguityChoiceIndex(null);
    },
    [setDateTimeInput, setAmbiguityChoiceIndex],
  );

  const setMinute = useCallback(
    (minute: number | null) => {
      setDateTimeInput((current) => ({ ...current, minute }));
      setAmbiguityChoiceIndex(null);
    },
    [setDateTimeInput, setAmbiguityChoiceIndex],
  );

  const setToday = useCallback(() => {
    const today = calendarDateInZone(resolvedSourceZone, Date.now());
    setDateTimeInput((current) => ({ ...current, dateIso: formatIsoDate(today) }));
    setAmbiguityChoiceIndex(null);
  }, [resolvedSourceZone, setDateTimeInput, setAmbiguityChoiceIndex]);

  const setTomorrow = useCallback(() => {
    const tomorrow = addCalendarDays(calendarDateInZone(resolvedSourceZone, Date.now()), 1);
    setDateTimeInput((current) => ({ ...current, dateIso: formatIsoDate(tomorrow) }));
    setAmbiguityChoiceIndex(null);
  }, [resolvedSourceZone, setDateTimeInput, setAmbiguityChoiceIndex]);

  const setNow = useCallback(() => {
    setDateTimeInput(computeDefaultDateTimeInput(resolvedSourceZone));
    setAmbiguityChoiceIndex(null);
  }, [resolvedSourceZone, setDateTimeInput, setAmbiguityChoiceIndex]);

  const chooseAmbiguousCandidate = useCallback(
    (index: number) => {
      setAmbiguityChoiceIndex(index);
      setAnnouncement("Occurrence selected");
    },
    [setAmbiguityChoiceIndex, setAnnouncement],
  );

  const addTargetCity = useCallback(
    (entry: CityEntry): AddTargetResult => {
      const result = addTarget(targets, entry, generateId());
      if (result.ok) {
        setTargets(result.targets);
        setAnnouncement(`${entry.city} added`);
      }
      return result;
    },
    [targets, setTargets, setAnnouncement],
  );

  const removeTargetCity = useCallback(
    (id: string) => {
      const removed = targets.find((target) => target.id === id);
      setTargets((current) => removeTarget(current, id));
      if (removed) setAnnouncement(`${removed.city} removed`);
    },
    [targets, setTargets, setAnnouncement],
  );

  const moveTargetCityUp = useCallback(
    (id: string) => {
      const moved = targets.find((target) => target.id === id);
      setTargets((current) => moveTargetUp(current, id));
      if (moved) setAnnouncement(`${moved.city} moved up`);
    },
    [targets, setTargets, setAnnouncement],
  );

  const moveTargetCityDown = useCallback(
    (id: string) => {
      const moved = targets.find((target) => target.id === id);
      setTargets((current) => moveTargetDown(current, id));
      if (moved) setAnnouncement(`${moved.city} moved down`);
    },
    [targets, setTargets, setAnnouncement],
  );

  const setHourFormat = useCallback(
    (format: HourFormat) => {
      setHourFormatState(format);
      setAnnouncement(format === "12" ? "12-hour format selected" : "24-hour format selected");
    },
    [setHourFormatState, setAnnouncement],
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
