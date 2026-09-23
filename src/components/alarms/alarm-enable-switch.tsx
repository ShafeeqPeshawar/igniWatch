type AlarmEnableSwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
};

// A genuine role="switch", not a checkbox styled to look like one — state
// is never colour-only (the thumb position is the primary cue, and
// aria-checked carries it for assistive tech). Reused for both an alarm
// row's enabled/disabled control and the Add/Edit form's notify toggle,
// the only two on/off controls Phase 7C1 needs.
export function AlarmEnableSwitch({ checked, onCheckedChange, ariaLabel }: AlarmEnableSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onCheckedChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
        checked ? "border-accent-solid bg-accent-solid" : "border-border bg-background"
      }`}
    >
      <span
        aria-hidden="true"
        className={`h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}
