import type { StopwatchDisplayMode } from "@/hooks/use-stopwatch-display-mode";

type DisplayModeToggleProps = {
  mode: StopwatchDisplayMode;
  onChange: (mode: StopwatchDisplayMode) => void;
};

// A display selector, not a face picker (Precision is still the only
// analog face — see docs/ROADMAP.md) and not a stopwatch action:
// selecting a mode never starts/pauses/resumes/resets the stopwatch or
// touches elapsed time, only which visualization renders it (see
// stopwatch-app.tsx). Same compact segmented-control technique already
// proven by the Time Zone Converter's 12h/24h toggle — `role="group"`
// with `aria-pressed` pills, not a `radiogroup`, since this is a
// persistent two-way toggle rather than a one-time required choice.
// Selected state is never colour-only: the selected pill also gets a
// solid fill and a text-colour change (muted → white), and `aria-pressed`
// carries the real accessible state regardless of either.
export function DisplayModeToggle({ mode, onChange }: DisplayModeToggleProps) {
  return (
    <div
      role="group"
      aria-label="Display mode"
      className="inline-flex items-center gap-0.5 rounded-full border border-border bg-surface p-1"
    >
      <button
        type="button"
        onClick={() => onChange("digital")}
        aria-pressed={mode === "digital"}
        className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
          mode === "digital" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
        }`}
      >
        Digital
      </button>
      <button
        type="button"
        onClick={() => onChange("analog")}
        aria-pressed={mode === "analog"}
        className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
          mode === "analog" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
        }`}
      >
        Analog
      </button>
    </div>
  );
}
