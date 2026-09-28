import { BellRing, Plus } from "lucide-react";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import { isReminderCompleted, sortRemindersByUrgency } from "@/lib/scheduling/alarm-list";
import { useActiveOccurrenceKeys } from "@/hooks/use-active-occurrence-keys";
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
  onDone: (id: string, occurrenceKey: string) => void;
  onAdd: () => void;
};

/**
 * Phase 7E.3 — the Reminders section's list, matching `AlarmList`'s own
 * "a single divided list, not an admin dashboard" shape exactly, with its
 * own empty state (Reminder-specific wording, never Alarm's).
 *
 * **Phase 7E.4 — urgency-ordered, and completed one-offs filtered out.**
 * `isReminderCompleted` (§O) hides a Reminder whose single `once`/
 * `relative` occurrence has already been acknowledged via Done — a
 * presentation-only filter, no persistence mutation, no Reminder history
 * to move it to. The remaining, still-actionable Reminders are ordered by
 * `sortRemindersByUrgency`: active due Reminders first, then inactive
 * Overdue ones, then enabled future Reminders by next-occurrence
 * ascending, then disabled Reminders last — replacing the interim
 * `sortByNextOccurrenceAscending` this list used in 7E.3 (that function
 * itself is untouched, still exported/tested, simply no longer this
 * list's own choice now that active/overdue state is available). Reuses
 * the exact same read-only active-occurrence-key projection `ReminderRow`
 * itself also consumes — no second store.
 */
export function ReminderList({
  reminders,
  now,
  hourFormat,
  localTimeZone,
  addTriggerId,
  onToggleEnabled,
  onEdit,
  onDelete,
  onDone,
  onAdd,
}: ReminderListProps) {
  const activeOccurrenceKeys = useActiveOccurrenceKeys();
  const visible = reminders.filter((reminder) => !isReminderCompleted(reminder, now, localTimeZone));

  if (visible.length === 0) {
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

  const sorted = sortRemindersByUrgency(visible, now, localTimeZone, activeOccurrenceKeys);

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
          onDone={onDone}
        />
      ))}
    </ul>
  );
}
