"use client";

import { useSyncExternalStore } from "react";
import { serverClockSnapshot, wallClockStore } from "@/lib/timing/clock-store";
import { getClockHandAngles } from "@/lib/timing/clock-hands";
import { getZonedClockParts } from "@/lib/timezone/zoned-clock-parts";
import { resolveLocalTimeZone } from "@/lib/timezone/resolve-local-timezone";
import { formatZoneTime, resolveDefaultHourFormat } from "@/lib/timezone/timezone-format";

const HOUR_TICK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

/**
 * The homepage's live analogue clock: the visitor's own device time, in
 * the original preview face and colours.
 *
 * Time comes from the same 1 Hz `wallClockStore` the World Clock list
 * uses, and the zone, hand geometry and digital reading from the World
 * Clock's own helpers (resolveLocalTimeZone, getZonedClockParts,
 * getClockHandAngles, formatZoneTime). Every tick re-reads the real time,
 * and the store re-reads it as soon as a backgrounded tab becomes visible
 * again, so the hands are never stale or catching up.
 *
 * Hydration: the server snapshot is 0, so the server render and the
 * first client render both show the face with no hands and a "--:--:--"
 * placeholder; the real time appears right after hydration. The face has
 * a fixed size and the digital reading uses tabular digits with a
 * reserved minimum width, so nothing shifts when the time arrives.
 *
 * Accessibility: the dial stays aria-hidden; the digital reading below is
 * the readable source. It is plain text with `aria-live="off"`, so screen
 * readers read it on demand but never announce each tick.
 */
export function ClockPreview() {
  const now = useSyncExternalStore(wallClockStore.subscribe, wallClockStore.getSnapshot, serverClockSnapshot);
  const isReady = now > 0;
  // Read fresh each render (never cached) so a changed device zone shows on the next tick.
  const timeZone = isReady ? resolveLocalTimeZone() : "UTC";
  // Whole seconds: the second hand steps once a second, in time with the digits.
  const angles = isReady ? getClockHandAngles(getZonedClockParts(now, timeZone)) : null;

  return (
    <div>
      <div
        aria-hidden="true"
        className="relative mx-auto h-64 w-64 rounded-full border border-border bg-surface shadow-lg sm:h-80 sm:w-80"
      >
        <svg viewBox="0 0 200 200" className="h-full w-full">
          {HOUR_TICK_ANGLES.map((angle) => (
            <line
              key={angle}
              x1="100"
              y1="16"
              x2="100"
              y2="30"
              strokeWidth="3"
              strokeLinecap="round"
              className="stroke-foreground-muted"
              transform={`rotate(${angle} 100 100)`}
            />
          ))}

          {angles && (
            <g data-clock-hands="">
              <line
                data-hand="hour"
                x1="100"
                y1="100"
                x2="100"
                y2="58"
                strokeWidth="5"
                strokeLinecap="round"
                className="stroke-foreground"
                transform={`rotate(${angles.hourDeg} 100 100)`}
              />
              <line
                data-hand="minute"
                x1="100"
                y1="100"
                x2="100"
                y2="36"
                strokeWidth="4"
                strokeLinecap="round"
                className="stroke-foreground"
                transform={`rotate(${angles.minuteDeg} 100 100)`}
              />
              <line
                data-hand="second"
                x1="100"
                y1="114"
                x2="100"
                y2="30"
                strokeWidth="2"
                strokeLinecap="round"
                className="stroke-accent"
                transform={`rotate(${angles.secondDeg} 100 100)`}
              />
            </g>
          )}

          <circle cx="100" cy="100" r="4" className="fill-foreground" />
        </svg>
      </div>

      <div className="mt-4 text-center">
        <p className="text-sm text-foreground-muted">Your local time</p>
        <p
          data-local-time=""
          aria-live="off"
          className="mt-1 inline-block min-w-[11ch] font-display text-2xl tabular-nums tracking-tight text-foreground"
        >
          {isReady ? formatZoneTime(now, timeZone, resolveDefaultHourFormat(), true) : "--:--:--"}
        </p>
      </div>
    </div>
  );
}
