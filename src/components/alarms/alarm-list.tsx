import { AlarmClock, Plus } from "lucide-react";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { AlarmRow } from "./alarm-row";

type AlarmListProps = {
  alarms: ScheduledItemDefinition[];
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  /** Applied to the empty-state's own Add Alarm button, so focus can return to a single, stable element regardless of whether the list was empty or populated when the dialog opened — the two buttons are mutually exclusive (see AlarmsApp), so sharing one id is safe. */
  addTriggerId: string;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onClearMissed: (id: string, occurrenceKey: string) => void;
  onAdd: () => void;
};

// A single divided list, matching World Clock's LocationList — an
// elegant instrument list, not an admin dashboard. The empty state is
// the sole Add Alarm entry point while no alarms exist (AlarmsApp only
// renders its own toolbar Add Alarm once the list is populated), and
// invites the action directly rather than showing marketing copy.
export function AlarmList({ alarms, now, hourFormat, localTimeZone, addTriggerId, onToggleEnabled, onEdit, onDelete, onClearMissed, onAdd }: AlarmListProps) {
  if (alarms.length === 0) {
    return (
      <div className="flex flex-col items-center gap-3 border-t border-border py-10 text-center">
        <AlarmClock className="h-6 w-6 text-foreground-muted" aria-hidden="true" />
        <div>
          <p className="text-sm font-medium text-foreground">No alarms yet</p>
          <p className="mt-1 text-sm text-foreground-muted">
            Set your first alarm and igniWatch will keep track of what comes next.
          </p>
        </div>
        <button
          type="button"
          id={addTriggerId}
          onClick={onAdd}
          className="inline-flex items-center gap-1.5 rounded-full bg-accent-solid px-4 py-2 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Alarm
        </button>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border border-t border-border">
      {alarms.map((alarm) => (
        <AlarmRow
          key={alarm.id}
          alarm={alarm}
          now={now}
          hourFormat={hourFormat}
          localTimeZone={localTimeZone}
          onToggleEnabled={onToggleEnabled}
          onEdit={onEdit}
          onDelete={onDelete}
          onClearMissed={onClearMissed}
        />
      ))}
    </ul>
  );
}
