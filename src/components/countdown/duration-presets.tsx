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
export function DurationPresets({ durationMs, onSelect }: DurationPresetsProps) {
  return (
    <div role="group" aria-label="Preset durations" className="flex flex-wrap items-center justify-center gap-2">
      {PRESETS.map((preset) => {
        const isActive = durationMs === preset.ms;
        return (
          <button
            key={preset.label}
            type="button"
            onClick={() => onSelect(preset.ms)}
            aria-pressed={isActive}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-150 ${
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
