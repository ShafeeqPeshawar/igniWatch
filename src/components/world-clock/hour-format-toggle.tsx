import type { HourFormat } from "@/lib/timezone/timezone-format";

type HourFormatToggleProps = {
  value: HourFormat;
  onChange: (value: HourFormat) => void;
};

// Same two-state pill pattern as Pomodoro's Auto-start toggle — compact,
// doesn't compete visually with the clock. Default comes from the
// browser/OS locale (see resolveDefaultHourFormat); this only ever shows
// the current effective value and lets the user override it explicitly.
export function HourFormatToggle({ value, onChange }: HourFormatToggleProps) {
  return (
    <div
      role="group"
      aria-label="Hour format"
      className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1"
    >
      <button
        type="button"
        onClick={() => onChange("12")}
        aria-pressed={value === "12"}
        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
          value === "12" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
        }`}
      >
        12h
      </button>
      <button
        type="button"
        onClick={() => onChange("24")}
        aria-pressed={value === "24"}
        className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
          value === "24" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
        }`}
      >
        24h
      </button>
    </div>
  );
}
