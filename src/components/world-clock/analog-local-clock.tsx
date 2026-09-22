"use client";

import { useSyncExternalStore } from "react";
import { serverClockSnapshot, sharedClockStore } from "@/lib/timing/clock-store";
import { getZonedClockParts } from "@/lib/timezone/zoned-clock-parts";
import { formatZoneTime, humanizeTimeZoneLabel, type HourFormat } from "@/lib/timezone/timezone-format";
import { PrecisionAnalogClock } from "@/components/analog/precision-analog-clock";
import { MinimalAnalogClock } from "@/components/analog/minimal-analog-clock";
import { ClassicAnalogClock } from "@/components/analog/classic-analog-clock";
import { DEFAULT_ANALOG_ACCENT, DEFAULT_ANALOG_FACE, type AnalogAccent, type AnalogFace } from "@/lib/analog/analog-preferences";

type AnalogLocalClockProps = {
  timeZone: string;
  hourFormat: HourFormat;
  face?: AnalogFace;
  accent?: AnalogAccent;
};

// Smaller than the Analog Stopwatch's own tiers (w-64/w-80): the World
// Clock hero sits above a potentially long saved-city list, so it needs
// enough presence to feel like a timepiece without pushing that list far
// below the fold. No Focus tier — World Clock has no fullscreen/focus
// mode in this phase. Mobile/base (w-56, 224px) was explicitly approved
// unchanged by human review (6D4); desktop grew moderately (sm:w-64 ->
// sm:w-[280px]) after that same review found it undersized relative to
// the available hero space — a real, deliberate bump, not the Stopwatch's
// own dominant fullscreen-tier scale.
const HERO_SIZE_CLASSES = "w-56 sm:w-[280px]";

/**
 * The isolated, high-frequency leaf behind World Clock's Analog Local
 * hero — the ONLY World Clock component that subscribes to
 * `sharedClockStore` (the same 60Hz RAF store the Analog Stopwatch
 * already uses, reused directly, not duplicated). `WorldClockApp`/
 * `useWorldClock`, the saved-location list, and every other World Clock
 * component continue reading the existing 1Hz `wallClockStore` exactly
 * as before this phase — completely unaffected by this subscription,
 * since it lives entirely inside this one leaf (see
 * docs/ARCHITECTURE.md, Phase 6D3).
 *
 * Deliberately receives only stable, discrete props (`timeZone`,
 * `hourFormat`, `face` since Phase 6E3, and `accent` since Phase 6E5.4)
 * from `WorldClockApp` — never a RAF-changing timestamp
 * passed down from the parent, which would defeat the isolation this
 * component exists to provide. It obtains its own high-frequency `now`
 * internally and derives every hand position fresh from that absolute
 * snapshot on every tick — never accumulated/incremented — so a
 * backgrounded tab resolves to the correct current time immediately on
 * return, with no drift and no catch-up animation, the same guarantee
 * every other `clock-store.ts` consumer already has.
 *
 * Renders its own copy of the "Local Time" / humanized-zone header,
 * matching `LocalClockHero`'s existing markup, rather than extracting a
 * shared header component — `LocalClockHero` itself is left completely
 * unmodified (the established, already-reviewed Digital hero is the
 * regression boundary for this phase), and a few duplicated lines of
 * static header JSX are preferable to touching it.
 */
export function AnalogLocalClock({
  timeZone,
  hourFormat,
  face = DEFAULT_ANALOG_FACE,
  accent = DEFAULT_ANALOG_ACCENT,
}: AnalogLocalClockProps) {
  const now = useSyncExternalStore(sharedClockStore.subscribe, sharedClockStore.getSnapshot, serverClockSnapshot);
  const isReady = now > 0;
  const parts = isReady ? getZonedClockParts(now, timeZone) : { hour: 0, minute: 0, second: 0, millisecond: 0 };

  return (
    <div className="flex flex-col items-center text-center">
      <div className="flex flex-col items-center gap-1">
        <p className="text-xs font-medium uppercase tracking-wide text-accent">Local Time</p>
        <p className="text-sm text-foreground-muted">{humanizeTimeZoneLabel(timeZone)}</p>
      </div>

      {/* data-analog-accent scopes the Phase 6E5.2 --analog-accent CSS
          variable to exactly this wrapper — the smallest element
          containing the analog SVG instrument and nothing else (not the
          "Local Time" header above it, not the digital companion below
          it). See docs/ARCHITECTURE.md, Phase 6E5.4. */}
      <div className={`mt-4 aspect-square ${HERO_SIZE_CLASSES}`} data-analog-accent={accent}>
        {face === "minimal" ? (
          <MinimalAnalogClock hour={parts.hour} minute={parts.minute} second={parts.second + parts.millisecond / 1000} />
        ) : face === "classic" ? (
          <ClassicAnalogClock hour={parts.hour} minute={parts.minute} second={parts.second + parts.millisecond / 1000} />
        ) : (
          <PrecisionAnalogClock hour={parts.hour} minute={parts.minute} second={parts.second + parts.millisecond / 1000} />
        )}
      </div>

      {/* mt-3, not mt-4 — human review (6D4) found the companion slightly
          detached from the face; brought a step closer without reducing
          its own size/legibility or turning it into a separate surface. */}
      <p className="mt-3 whitespace-nowrap font-display tabular-nums tracking-tight text-foreground text-xl sm:text-2xl" aria-live="off">
        {isReady ? formatZoneTime(now, timeZone, hourFormat, true) : "--:--:--"}
      </p>
    </div>
  );
}
