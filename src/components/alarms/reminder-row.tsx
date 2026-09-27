import { Pencil, Trash2 } from "lucide-react";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import { formatAlarmDisplayTime, resolveOccurrenceDayLabel } from "@/lib/scheduling/presentation";
import { reminderModeLabel, reminderModeOf } from "@/lib/scheduling/reminder-form";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { AlarmEnableSwitch } from "./alarm-enable-switch";

type ReminderRowProps = {
  reminder: ScheduledItemDefinition;
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
};

/**
 * Phase 7E.3 — one Reminder row. Deliberately inverts `AlarmRow`'s own
 * hierarchy per the Phase 7E.1 freeze: the **message** is the visual hero
 * here, scheduled timing secondary (an Alarm row's hero is its time) —
 * this is a presentation-only difference; the row reuses the exact same
 * already-existing, kind-agnostic scheduling formatters `AlarmRow`
 * already does (`formatAlarmDisplayTime`), plus `resolveOccurrenceDayLabel`
 * (Human-test fix, Round 1 — the day-label equivalent of
 * `formatAlarmDisplayTime`'s own arrived/passed-occurrence fallback, so a
 * due/past once or relative Reminder keeps its truthful "Today"/"Tomorrow"
 * wording instead of silently dropping it), never a second scheduling-text
 * implementation. No Done/Overdue presentation exists yet — that is Phase
 * 7E.4's scope; this round only implements management controls
 * (enable/disable, edit, delete), reusing the identical `AlarmEnableSwitch`
 * accessible-switch pattern and the identical Edit/Delete icon-button
 * shape `AlarmRow` already established, so the two rows read as siblings
 * within one coherent scheduling tool rather than two unrelated designs.
 */
export function ReminderRow({ reminder, now, hourFormat, localTimeZone, onToggleEnabled, onEdit, onDelete }: ReminderRowProps) {
  const scheduledTime = formatAlarmDisplayTime(reminder, now, localTimeZone, hourFormat);
  const dayLabel = resolveOccurrenceDayLabel(reminder, now, localTimeZone);
  const scheduledLabel = dayLabel ? `${dayLabel} · ${scheduledTime}` : scheduledTime;
  const modeLabel = reminderModeLabel(reminderModeOf(reminder.recurrence));

  const switchLabel = `${reminder.label}, ${scheduledLabel}`;

  return (
    <li className="py-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <AlarmEnableSwitch
            checked={reminder.enabled}
            onCheckedChange={(next) => onToggleEnabled(reminder.id, next)}
            ariaLabel={`${reminder.enabled ? "Disable" : "Enable"} reminder: ${switchLabel}`}
          />
          <div className="min-w-0">
            <p className={`truncate text-base font-medium ${reminder.enabled ? "text-foreground" : "text-foreground-muted"}`}>
              {reminder.label}
            </p>
            <p className="mt-0.5 truncate text-xs text-foreground-muted">
              {modeLabel} · {scheduledLabel}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => onEdit(reminder.id)}
            aria-label={`Edit reminder: ${switchLabel}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(reminder.id)}
            aria-label={`Delete reminder: ${switchLabel}`}
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </li>
  );
}
