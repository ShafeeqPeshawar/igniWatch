const PRESETS = [
  { label: "1 min", ms: 60_000 },
  { label: "5 min", ms: 5 * 60_000 },
  { label: "10 min", ms: 10 * 60_000 },
  { label: "15 min", ms: 15 * 60_000 },
  { label: "30 min", ms: 30 * 60_000 },
  { label: "45 min", ms: 45 * 60_000 },
  { label: "1 hour", ms: 60 * 60_000 },
] as const;

type DurationPresetsProps = {
  durationMs: number;
  onSelect: (ms: number) => void;
};

// Selecting a preset only configures the duration — it never starts the
// timer by itself, so there's no accidental-start risk from a stray tap.
//
// Layout:
// - Phones (below sm): four per row, centred, so the seven presets sit as
//   4 + 3 (never a lone button on the last row). Each button is a quarter
//   of the row minus the three 0.5rem gaps, and at least 44px tall.
// - sm and up: one row. The row is `w-max` and `flex-nowrap`, so it takes
//   the width of its seven pills (about 570px) rather than the Countdown
//   section's 528px content box; the section centres it (flex
//   items-center), so it extends a little into the section's side padding
//   instead of wrapping "1 hour" onto a line of its own.
export function DurationPresets({ durationMs, onSelect }: DurationPresetsProps) {
  return (
    <div
      role="group"
      aria-label="Preset durations"
      className="flex w-full flex-wrap items-center justify-center gap-2 sm:w-max sm:flex-nowrap"
    >
      {PRESETS.map((preset) => {
        const isActive = durationMs === preset.ms;
        return (
          <button
            key={preset.label}
            type="button"
            onClick={() => onSelect(preset.ms)}
            aria-pressed={isActive}
            className={`min-h-11 w-[calc((100%-1.5rem)/4)] whitespace-nowrap rounded-full border px-2 py-2 text-sm font-medium transition-colors duration-150 sm:min-h-0 sm:w-auto sm:px-4 ${
              isActive
                ? "border-accent-solid bg-accent-solid text-white"
                : "border-border text-foreground-muted hover:border-accent/40 hover:text-foreground"
            }`}
          >
            {preset.label}
          </button>
        );
      })}
    </div>
  );
}
