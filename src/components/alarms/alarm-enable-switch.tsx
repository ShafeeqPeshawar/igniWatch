type AlarmEnableSwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel: string;
  /**
   * Phase 7D.2 — additive, optional, defaults to `false`. Used by the
   * Add/Edit form's notify toggle while browser notification permission is
   * `"denied"` (or a permission request is in flight): the switch still
   * accurately displays the *persisted* preference (never silently
   * rewritten), but cannot be interacted with — honestly conveying "this
   * preference is stored but currently can't take effect" rather than
   * offering a control that looks live but silently does nothing.
   */
  disabled?: boolean;
};

// A genuine role="switch", not a checkbox styled to look like one — state
// is never colour-only (the thumb position is the primary cue, and
// aria-checked carries it for assistive tech). Reused for an alarm row's
// enabled/disabled control and the Add/Edit form's notify toggle.
export function AlarmEnableSwitch({ checked, onCheckedChange, ariaLabel, disabled = false }: AlarmEnableSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 ${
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
