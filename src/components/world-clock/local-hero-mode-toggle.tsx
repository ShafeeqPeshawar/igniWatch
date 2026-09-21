import type { WorldClockDisplayMode } from "@/hooks/use-world-clock-display-mode";

type LocalHeroModeToggleProps = {
  mode: WorldClockDisplayMode;
  onChange: (mode: WorldClockDisplayMode) => void;
};

// A display selector for the Local hero only — saved cities remain
// digital regardless of this setting (see docs/UI-UX.md). Deliberately
// matches HourFormatToggle's exact sizing (not the Stopwatch's own
// differently-sized Digital/Analog toggle), since the two sit side by
// side in this same toolbar and should read as one related pair of
// display controls, not two independently-styled pieces borrowed from
// different pages.
export function LocalHeroModeToggle({ mode, onChange }: LocalHeroModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Local hero display mode"
      className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1"
    >
      <button
        type="button"
        onClick={() => onChange("digital")}
        aria-pressed={mode === "digital"}
        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
          mode === "digital" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
        }`}
      >
        Digital
      </button>
      <button
        type="button"
        onClick={() => onChange("analog")}
        aria-pressed={mode === "analog"}
        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
          mode === "analog" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
        }`}
      >
        Analog
      </button>
    </div>
  );
}
