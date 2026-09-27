import { BellRing, Plus } from "lucide-react";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import { sortByNextOccurrenceAscending } from "@/lib/scheduling/alarm-list";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { ReminderRow } from "./reminder-row";

type ReminderListProps = {
  reminders: ScheduledItemDefinition[];
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  addTriggerId: string;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onAdd: () => void;
};

/**
 * Phase 7E.3 — the Reminders section's list, matching `AlarmList`'s own
 * "a single divided list, not an admin dashboard" shape exactly, with its
 * own empty state (Reminder-specific wording, never Alarm's). Rows are
 * ordered by next-occurrence ascending (`sortByNextOccurrenceAscending`,
 * new this phase, additive-only — `AlarmList` itself remains unsorted/
 * insertion-order, completely unmodified) so the soonest Reminder always
 * reads first, with disabled/no-next-occurrence items trailing.
 */
export function ReminderList({ reminders, now, hourFormat, localTimeZone, addTriggerId, onToggleEnabled, onEdit, onDelete, onAdd }: ReminderListProps) {
  if (reminders.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 border-t border-border py-10 text-center">
        <BellRing className="h-6 w-6 text-foreground-muted" aria-hidden="true" />
        <p className="text-sm font-medium text-foreground">No reminders yet</p>
        <button
          type="button"
          id={addTriggerId}
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 rounded-full bg-accent-solid px-4 py-2 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Reminder
        </button>
      </div>
    );
  }

  const sorted = sortByNextOccurrenceAscending(reminders, now, localTimeZone);

  return (
    <ul className="divide-y divide-border border-t border-border">
      {sorted.map((reminder) => (
        <ReminderRow
          key={reminder.id}
          reminder={reminder}
          now={now}
          hourFormat={hourFormat}
          localTimeZone={localTimeZone}
          onToggleEnabled={onToggleEnabled}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </ul>
  );
}
