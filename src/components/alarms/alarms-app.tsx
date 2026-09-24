"use client";

import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { useAlarms } from "@/hooks/use-alarms";
import { findEarliestUpcomingAlarm } from "@/lib/scheduling/alarm-list";
import { formatNextOccurrenceDayLabel } from "@/lib/scheduling/presentation";
import { formatZoneTime } from "@/lib/timezone/timezone-format";
import { HourFormatToggle } from "@/components/world-clock/hour-format-toggle";
import { AlarmList } from "./alarm-list";
import { AlarmFormDialog } from "./alarm-form-dialog";
import { DeleteAlarmDialog } from "./delete-alarm-dialog";

type DialogState = { mode: "add" } | { mode: "edit"; id: string } | null;

const ADD_ALARM_TRIGGER_ID = "add-alarm-trigger";

// Visual hierarchy, top to bottom: Alarms identity -> next-alarm hero
// (time + hour-format preference, one temporal instrument, not two
// stacked pieces) -> alarm list, whose own header carries Add Alarm once
// alarms exist -> SEO content (rendered by the route, not here). The
// empty state supplies the sole Add Alarm action instead, so there is
// never more than one primary call to action on screen at once. See
// docs/UI-UX.md.
export function AlarmsApp() {
  const alarms = useAlarms();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const isReady = alarms.now > 0;
  const nextAlarm = isReady ? findEarliestUpcomingAlarm(alarms.alarms, alarms.now, alarms.localTimeZone) : null;
  const hasAlarms = alarms.alarms.length > 0;

  const editingDefinition = dialog?.mode === "edit" ? alarms.alarms.find((item) => item.id === dialog.id) ?? null : null;
  const pendingDeleteAlarm = pendingDeleteId ? alarms.alarms.find((item) => item.id === pendingDeleteId) ?? null : null;

  function handleCloseDialog() {
    setDialog(null);
    document.getElementById(ADD_ALARM_TRIGGER_ID)?.focus();
  }

  /**
   * The exact element that opened the delete confirmation — captured via
   * `document.activeElement` at the moment the trash icon is activated
   * (by mouse OR keyboard: a button click/Enter/Space always focuses the
   * button first, so this is reliable for either), never reconstructed
   * afterward from a DOM id. Both this and the close reason live in
   * refs, not state — they never affect render output, only which
   * external DOM element the effect below focuses. `deleteCloseToken`
   * is the one piece of actual state: a plain counter whose only job is
   * to change (via a functional update, so it never needs to be reset)
   * and thereby run the effect once per close. The effect reads the
   * refs and performs a `.focus()` call — a side effect on the DOM, the
   * external system effects exist to synchronize with — and deliberately
   * never calls `setState` itself, which would cascade another render
   * for no reason. Running the actual focus call inside an effect
   * (rather than synchronously in the same click handler that calls
   * `setPendingDeleteId`) is what guarantees it happens *after* React
   * has committed whatever DOM change closed the dialog, instead of
   * racing that commit — the bug a same-tick `getElementById(...)
   * .focus()` right after `setState` was exposed to (see
   * docs/ARCHITECTURE.md, the delete-confirmation focus-restoration fix).
   */
  const deleteOpenerRef = useRef<HTMLElement | null>(null);
  const deleteCloseReasonRef = useRef<"cancel" | "confirm" | null>(null);
  const [deleteCloseToken, setDeleteCloseToken] = useState(0);

  useEffect(() => {
    if (deleteCloseToken === 0) return; // Nothing has closed yet — the initial mount.
    if (deleteCloseReasonRef.current === "cancel") {
      // The opener (the row's own trash icon) still exists — Cancel/
      // Escape/backdrop-dismiss never remove anything, so restoring
      // focus to the exact element that opened the dialog is always
      // safe here. Human-verified in a real browser (Chrome/Windows):
      // the stored opener is the correct Delete trigger, remains
      // connected to the document through the close, `.focus()`
      // successfully makes it `document.activeElement`, and it's still
      // the active element on the next animation frame — nothing steals
      // focus afterward. See docs/ACCESSIBILITY.md.
      deleteOpenerRef.current?.focus();
    } else {
      // Confirmed deletion removes the alarm whose trash icon opened
      // this dialog — that element no longer exists, so focusing it
      // would silently do nothing. Add Alarm is the nearest stable
      // management control that's always present after a deletion
      // (still in the toolbar if alarms remain, or newly the empty
      // state's own button if that was the last one) — chosen over
      // "the next alarm's trash icon" since there may be no next alarm,
      // and over doing nothing, which would strand keyboard focus.
      document.getElementById(ADD_ALARM_TRIGGER_ID)?.focus();
    }
    deleteOpenerRef.current = null;
  }, [deleteCloseToken]);

  // Deletion is permanent local removal with no Undo — clicking the
  // trash icon only ever requests confirmation; nothing is removed until
  // DeleteAlarmDialog's Delete button explicitly confirms (Phase 7C1
  // delete-confirmation refinement).
  function handleRequestDelete(id: string) {
    deleteOpenerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setPendingDeleteId(id);
  }

  // Cancel, Escape, and backdrop-dismiss all resolve to this same single
  // path (DeleteAlarmDialog's `onCancel` prop) — never three separate
  // close handlers to keep in sync.
  function handleCancelDelete() {
    setPendingDeleteId(null);
    deleteCloseReasonRef.current = "cancel";
    setDeleteCloseToken((token) => token + 1);
  }

  function handleConfirmDelete() {
    if (pendingDeleteId) alarms.removeAlarm(pendingDeleteId);
    setPendingDeleteId(null);
    deleteCloseReasonRef.current = "confirm";
    setDeleteCloseToken((token) => token + 1);
  }

  return (
    <section
      aria-label="Alarms"
      className="relative mx-auto flex w-full max-w-3xl flex-col items-center px-6 pb-10 pt-12 sm:pb-12 sm:pt-16"
    >
      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Alarms</h1>

      <div className="mt-8 flex flex-col items-center gap-1 text-center">
        <p className="text-xs font-medium uppercase tracking-wide text-foreground-muted">Next Alarm</p>
        {nextAlarm ? (
          <>
            <p className="mt-3 whitespace-nowrap font-display text-display-sm tabular-nums tracking-tight text-foreground sm:text-display-md">
              {formatZoneTime(nextAlarm.instant, alarms.localTimeZone, alarms.hourFormat)}
            </p>
            <p className="mt-2.5 text-sm text-foreground-muted">
              {formatNextOccurrenceDayLabel(nextAlarm.instant, alarms.now, alarms.localTimeZone)}
            </p>
            {nextAlarm.definition.label && (
              <p className="mt-0.5 text-sm font-medium text-foreground">{nextAlarm.definition.label}</p>
            )}
          </>
        ) : (
          <p className="mt-3 whitespace-nowrap font-display text-3xl tracking-tight text-foreground-muted sm:text-4xl">
            {isReady ? "No alarm set" : ""}
          </p>
        )}
        <div className="mt-4">
          <HourFormatToggle value={alarms.hourFormat} onChange={alarms.setHourFormat} />
        </div>
      </div>

      <div className="mt-9 w-full">
        {hasAlarms && (
          <div className="mb-4 flex justify-end">
            <button
              type="button"
              id={ADD_ALARM_TRIGGER_ID}
              onClick={() => setDialog({ mode: "add" })}
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent-solid px-4 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Alarm
            </button>
          </div>
        )}
        <AlarmList
          alarms={alarms.alarms}
          now={alarms.now}
          hourFormat={alarms.hourFormat}
          localTimeZone={alarms.localTimeZone}
          addTriggerId={ADD_ALARM_TRIGGER_ID}
          onToggleEnabled={alarms.setAlarmEnabled}
          onEdit={(id) => setDialog({ mode: "edit", id })}
          onDelete={handleRequestDelete}
          onClearMissed={alarms.acknowledgeOccurrence}
          onAdd={() => setDialog({ mode: "add" })}
        />
      </div>

      {dialog?.mode === "add" && (
        <AlarmFormDialog
          mode="add"
          initial={null}
          hourFormat={alarms.hourFormat}
          localTimeZone={alarms.localTimeZone}
          now={alarms.now}
          onAdd={alarms.addAlarm}
          onUpdate={alarms.updateAlarm}
          onClose={handleCloseDialog}
        />
      )}

      {dialog?.mode === "edit" && editingDefinition && (
        <AlarmFormDialog
          mode="edit"
          initial={editingDefinition}
          hourFormat={alarms.hourFormat}
          localTimeZone={alarms.localTimeZone}
          now={alarms.now}
          onAdd={alarms.addAlarm}
          onUpdate={alarms.updateAlarm}
          onClose={handleCloseDialog}
        />
      )}

      {pendingDeleteAlarm && (
        <DeleteAlarmDialog
          alarm={pendingDeleteAlarm}
          now={alarms.now}
          hourFormat={alarms.hourFormat}
          localTimeZone={alarms.localTimeZone}
          onCancel={handleCancelDelete}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Discrete structural announcements only (added/updated/deleted/
          enabled/disabled) — never a per-second/minute tick. See
          docs/ACCESSIBILITY.md. */}
      <p className="sr-only" role="status" aria-live="polite">
        {alarms.announcement}
      </p>
    </section>
  );
}
