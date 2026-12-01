import type { StopwatchDisplayMode } from "@/hooks/use-stopwatch-display-mode";

type DisplayModeToggleProps = {
  mode: StopwatchDisplayMode;
  onChange: (mode: StopwatchDisplayMode) => void;
};

const MODES: ReadonlyArray<{ mode: StopwatchDisplayMode; label: string }> = [
  { mode: "digital", label: "Digital" },
  { mode: "analog", label: "Analog" },
  { mode: "minimalist", label: "Minimalist" },
];

// A display selector, not a stopwatch action: selecting a mode never
// starts/pauses/resumes/resets the stopwatch or touches elapsed time or
// laps, only which visualization renders it (see stopwatch-app.tsx). (The
// analog dial's own Precision/Minimal/Classic faces are a separate picker
// shown in Analog mode.) Same compact segmented-control technique already
// proven by the Time Zone Converter's 12h/24h toggle — `role="group"`
// with `aria-pressed` pills, not a `radiogroup`, since this is a
// persistent toggle rather than a one-time required choice. Selected state
// is never colour-only: the selected pill also gets a solid fill and a
// text-colour change (muted → white), and `aria-pressed` carries the real
// accessible state regardless of either.
export function DisplayModeToggle({ mode, onChange }: DisplayModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Display mode"
      className="inline-flex items-center gap-0.5 rounded-full border border-border bg-surface p-1"
    >
      {MODES.map((option) => (
        <button
          key={option.mode}
          type="button"
          onClick={() => onChange(option.mode)}
          aria-pressed={mode === option.mode}
          className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
            mode === option.mode ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
