import { formatZoneDate, formatZoneTime, humanizeTimeZoneLabel, type HourFormat } from "@/lib/timezone/timezone-format";

type LocalClockHeroProps = {
  now: number;
  timeZone: string;
  hourFormat: HourFormat;
};

// The browser only ever gives us a *zone*, not a city — "Europe/London" is
// shared by London, Manchester, and the rest of the UK, so this never
// claims to know a specific city (see docs/UI-UX.md). `now === 0` is the
// one-render SSR/pre-hydration sentinel (see use-world-clock.ts) — shown
// as a neutral placeholder rather than formatting the Unix epoch into a
// misleading real-looking time.
//
// Sized at text-display-sm/md, not the md/lg pairing used elsewhere:
// text-display-lg is reserved across the app for *focus view* (see
// docs/UI-UX.md, Stopwatch), and the World Clock has no separate focus
// view — this is the only view, so it uses the same embedded-page scale
// every other tool caps its normal (non-focus) display at. Using the
// focus-view tier here was what made the hero read as oversized digits
// floating in whitespace rather than a proportioned composition.
export function LocalClockHero({ now, timeZone, hourFormat }: LocalClockHeroProps) {
  const isReady = now > 0;

  return (
    <div className="flex flex-col items-center text-center">
      <div className="flex flex-col items-center gap-1">
        <p className="text-xs font-medium uppercase tracking-wide text-accent">Local Time</p>
        <p className="text-sm text-foreground-muted">{humanizeTimeZoneLabel(timeZone)}</p>
      </div>
      <p
        className="mt-4 whitespace-nowrap font-display text-display-sm tabular-nums tracking-tight text-foreground sm:text-display-md"
        aria-live="off"
      >
        {isReady ? formatZoneTime(now, timeZone, hourFormat, true) : "--:--:--"}
      </p>
      <p className="mt-2.5 text-sm text-foreground-muted">{isReady ? formatZoneDate(now, timeZone) : ""}</p>
    </div>
  );
}
