import { CLASSIC_PLAN, DEEP_WORK_PLAN, type PomodoroPlan, type PresetId } from "@/lib/timing/pomodoro";

const PRESETS: ReadonlyArray<{ id: PresetId; label: string; plan: PomodoroPlan | null }> = [
  { id: "classic", label: "Classic", plan: CLASSIC_PLAN },
  { id: "deep-work", label: "Deep Work", plan: DEEP_WORK_PLAN },
  { id: "custom", label: "Custom", plan: null },
];

type SessionPresetsProps = {
  presetId: PresetId;
  currentPlan: PomodoroPlan;
  onSelect: (id: PresetId, plan: PomodoroPlan) => void;
};

function focusBreakMinutes(plan: PomodoroPlan): { focus: number; shortBreak: number } {
  return {
    focus: Math.round(plan.focusMs / 60_000),
    shortBreak: Math.round(plan.shortBreakMs / 60_000),
  };
}

// Selecting Classic/Deep Work loads their fixed plan; selecting Custom just
// switches into editable mode (see SessionPlanEditor), seeded from whatever
// plan is currently active — it never starts the session by itself. Classic
// and Deep Work show their focus/short-break minutes as secondary text
// directly on the selector, so a first-time user understands the basic
// pattern without reading the SEO copy below the tool; the long break is
// deliberately left out here to avoid overloading a compact pill with all
// three durations.
export function SessionPresets({ presetId, currentPlan, onSelect }: SessionPresetsProps) {
  return (
    <div role="group" aria-label="Session presets" className="flex flex-wrap items-center justify-center gap-2">
      {PRESETS.map((preset) => {
        const isActive = presetId === preset.id;
        const minutes = preset.plan ? focusBreakMinutes(preset.plan) : null;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset.id, preset.plan ?? currentPlan)}
            aria-pressed={isActive}
            aria-label={
              minutes ? `${preset.label}, ${minutes.focus} minute focus, ${minutes.shortBreak} minute short break` : preset.label
            }
            className={`flex flex-col items-center rounded-xl border px-5 py-2.5 transition-colors duration-150 ${
              isActive
                ? "border-accent-solid bg-accent-solid text-white"
                : "border-border text-foreground-muted hover:border-accent/40 hover:text-foreground"
            }`}
          >
            <span className="text-sm font-medium">{preset.label}</span>
            {minutes && (
              <span
                aria-hidden="true"
                className={`mt-0.5 text-[11px] tabular-nums ${isActive ? "text-white/75" : "text-foreground-muted/70"}`}
              >
                {minutes.focus} / {minutes.shortBreak} min
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
