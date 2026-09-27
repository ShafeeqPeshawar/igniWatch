"use client";

import { useEffect, useId, useRef } from "react";
import { formatAlarmDisplayTime } from "@/lib/scheduling/presentation";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { getFocusWrapTarget } from "@/hooks/use-focus-view";

type DeleteAlarmDialogProps = {
  alarm: ScheduledItemDefinition;
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * A lightweight confirmation step before permanent local deletion —
 * `role="alertdialog"` (not plain `"dialog"`), the WAI-ARIA pattern for
 * a modal that interrupts specifically to confirm a consequential
 * action. Same accessible shell as `AlarmFormDialog`/`LocationSearchDialog`
 * (Escape/backdrop-click cancel, a manual Tab trap via the existing
 * `getFocusWrapTarget`) — deliberately smaller, since this dialog has
 * exactly two buttons and no form fields. Reuses `formatAlarmDisplayTime`
 * (the same helper `AlarmRow`/`ReminderRow` both use for their own
 * scheduling text) so the item named in this confirmation is always
 * identified identically to how its row identifies it — never a second,
 * independently-derived time string. Deletion itself is not this
 * component's concern: `onConfirm` is the caller's existing `removeAlarm`,
 * invoked once, nothing new here.
 *
 * **Phase 7E.3 — kind-aware, the one tiny generalization this shared
 * confirmation genuinely needed** (`alarm.kind` already exists on the
 * definition; the component previously ignored it and always said
 * "alarm"). For `kind: "alarm"`, the heading/message text is byte-for-byte
 * identical to before this change — confirmed by the unmodified Alarm
 * delete tests. For `kind: "reminder"` (always labeled, by domain
 * validation), the heading reads "Delete reminder?" and the message always
 * uses the labeled phrasing — the unlabeled fallback is Alarm-only,
 * exactly as before, since a Reminder can never reach it.
 */
export function DeleteAlarmDialog({ alarm, now, hourFormat, localTimeZone, onCancel, onConfirm }: DeleteAlarmDialogProps) {
  const headingId = useId();
  const descriptionId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  const isReminder = alarm.kind === "reminder";
  const heading = isReminder ? "Delete reminder?" : "Delete alarm?";
  const time = formatAlarmDisplayTime(alarm, now, localTimeZone, hourFormat);
  const message = alarm.label
    ? `Delete "${alarm.label}"${isReminder ? "" : ` at ${time}`}? This can't be undone.`
    : `Delete the ${time} alarm? This can't be undone.`;

  useEffect(() => {
    cancelRef.current?.focus();
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onCancel();
        return;
      }
      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(container.querySelectorAll<HTMLElement>("button:not([disabled])"));
      if (focusable.length === 0) return;
      const target = getFocusWrapTarget<HTMLElement>(
        document.activeElement as HTMLElement | null,
        focusable[0],
        focusable[focusable.length - 1],
        event.shiftKey,
      );
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        className="w-full max-w-sm rounded-2xl border border-border bg-surface p-5 shadow-lg"
      >
        <h2 id={headingId} className="text-base font-semibold text-foreground">
          {heading}
        </h2>
        <p id={descriptionId} className="mt-2 text-sm text-foreground-muted">
          {message}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="rounded-full px-4 py-2 text-sm font-medium text-foreground-muted transition-colors duration-150 hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-full bg-foreground px-5 py-2 text-sm font-medium text-background transition duration-150 hover:opacity-90 active:scale-95"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
