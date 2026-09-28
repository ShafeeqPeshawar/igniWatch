import { AlertCircle, Pencil, Trash2 } from "lucide-react";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import {
  formatAlarmDisplayTime,
  resolveMissedOccurrenceForDisplay,
  resolveOccurrenceActionLabel,
  resolveOccurrenceDayLabel,
  resolvePastDueLabel,
} from "@/lib/scheduling/presentation";
import { resolveItemOccurrence } from "@/lib/scheduling/due-resolution";
import { reminderModeLabel, reminderModeOf } from "@/lib/scheduling/reminder-form";
import { formatZoneTime, type HourFormat } from "@/lib/timezone/timezone-format";
import { useActiveOccurrenceKeys } from "@/hooks/use-active-occurrence-keys";
import { AlarmEnableSwitch } from "./alarm-enable-switch";

type ReminderRowProps = {
  reminder: ScheduledItemDefinition;
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  /** Phase 7E.4 — acknowledges an Overdue occurrence via the same shared primitive Alarm's `onClearMissed`/the ringing surface's Done already use (`useAlarms.acknowledgeOccurrence`), never a new Reminder-specific acknowledgement path. */
  onDone: (id: string, occurrenceKey: string) => void;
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
 *
 * **Phase 7E.4 — Overdue presentation, reusing `AlarmRow`'s own
 * Missed-badge pattern exactly, word-for-word the same combiner
 * (`resolveMissedOccurrenceForDisplay`), the same active-occurrence-key
 * projection (`useActiveOccurrenceKeys`), and the same underlying
 * acknowledgement primitive — only the displayed word changes
 * (`resolvePastDueLabel("reminder")` → "Overdue," never "Missed") and the
 * action button reads "Done" (`resolveOccurrenceActionLabel("reminder")`)
 * instead of "Clear." Per the frozen "active beats Overdue" invariant,
 * `resolveMissedOccurrenceForDisplay` already suppresses this badge for
 * as long as the occurrence's key remains active in the runtime — no new
 * suppression logic needed here, reused exactly as `AlarmRow` uses it.
 * No extra "currently active" row label is added beyond that suppression
 * (deliberately — the global ringing surface already shows "Reminder
 * due" prominently; duplicating that inside this row would be noise).
 */
export function ReminderRow({ reminder, now, hourFormat, localTimeZone, onToggleEnabled, onEdit, onDelete, onDone }: ReminderRowProps) {
  const scheduledTime = formatAlarmDisplayTime(reminder, now, localTimeZone, hourFormat);
  const dayLabel = resolveOccurrenceDayLabel(reminder, now, localTimeZone);
  const scheduledLabel = dayLabel ? `${dayLabel} · ${scheduledTime}` : scheduledTime;
  const modeLabel = reminderModeLabel(reminderModeOf(reminder.recurrence));

  const activeOccurrenceKeys = useActiveOccurrenceKeys();
  const scheduleResolution = resolveItemOccurrence(reminder, now, localTimeZone);
  const overdueResolution = resolveMissedOccurrenceForDisplay(scheduleResolution, activeOccurrenceKeys);
  const overdueLabel = resolvePastDueLabel("reminder");
  const doneLabel = resolveOccurrenceActionLabel("reminder");

  const switchLabel = `${reminder.label}, ${scheduledLabel}`;

  const overdueIndicator = overdueResolution && (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground-muted">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        {overdueLabel} · {formatZoneTime(overdueResolution.occurrenceInstant, localTimeZone, hourFormat)}
      </span>
      <button
        type="button"
        onClick={() => onDone(reminder.id, overdueResolution.occurrenceKey)}
        aria-label={`${doneLabel}: ${switchLabel}`}
        className="text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-solid-hover"
      >
        {doneLabel}
      </button>
    </div>
  );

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
            {overdueIndicator}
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
