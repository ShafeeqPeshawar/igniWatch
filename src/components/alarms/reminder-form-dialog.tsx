"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { TimeInput } from "@/components/converter/time-input";
import { useCompletionSound } from "@/hooks/use-completion-sound";
import { primeAlarmAudio } from "@/hooks/use-alarm-audio-bridge";
import { useNotificationCapability } from "@/hooks/use-notification-capability";
import { resolveNotifyToggleIntent } from "@/lib/notifications/notification-capability";
import { getFocusWrapTarget } from "@/hooks/use-focus-view";
import { REMINDER_DEFAULT_RING_DURATION, REMINDER_DEFAULT_SOUND_ID, type ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import type { AddAlarmResult, UpdateAlarmInListResult } from "@/lib/scheduling/alarm-list";
import type { CreateScheduledItemInput, UpdateScheduledItemInput } from "@/lib/scheduling/occurrence";
import { formatCalendarDateIso, parseCalendarDateIso } from "@/lib/scheduling/alarm-form";
import {
  buildReminderRecurrenceRule,
  reminderModeLabel,
  reminderModeOf,
  resolveDurationValueForUnitChange,
  resolveRemainingDurationForEdit,
  type DurationUnit,
  type ReminderMode,
} from "@/lib/scheduling/reminder-form";
import { COMPLETION_SOUNDS, type CompletionSoundId } from "@/lib/audio/completion-sounds";
import { currentWallTimeParts } from "@/lib/timezone/wall-time";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { AlarmEnableSwitch } from "./alarm-enable-switch";
import { DurationInput } from "./duration-input";
import { ReminderSoundMenu } from "./reminder-sound-menu";

const REMINDER_MODES: ReadonlyArray<{ id: ReminderMode; label: string }> = [
  { id: "at-time", label: reminderModeLabel("at-time") },
  { id: "duration", label: reminderModeLabel("duration") },
];

/** A sensible starting duration for a brand-new "In a duration" Reminder, and the fallback when editing a relative Reminder whose target has already passed (nothing truthful to prefill — see `resolveRemainingDurationForEdit`). */
const DEFAULT_DURATION_VALUE = 30;
const DEFAULT_DURATION_UNIT: DurationUnit = "minutes";

const ERROR_MESSAGES: Record<string, string> = {
  "invalid-recurrence": "Choose a valid date, time, or duration.",
  "occurrence-before-creation": "That time has already passed. Choose a time in the future.",
  "empty-label": "Enter what to remind you about.",
  "not-found": "This reminder no longer exists.",
};

type ReminderFormDialogProps = {
  mode: "add" | "edit";
  /** The definition being edited — `null` for `mode: "add"`. */
  initial: ScheduledItemDefinition | null;
  hourFormat: HourFormat;
  localTimeZone: string;
  now: number;
  onAdd: (input: Omit<CreateScheduledItemInput, "id">) => AddAlarmResult;
  onUpdate: (id: string, input: UpdateScheduledItemInput) => UpdateAlarmInListResult;
  onClose: () => void;
};

/**
 * The Add/Edit Reminder dialog — Phase 7E.3. A deliberately **independent**
 * sibling of `AlarmFormDialog`, not an extension of it (Phase 7E.1 §G,
 * "Option C"): the two forms' actual field sets diverge too much to share
 * one component without either duplicating the entire Alarm form or
 * turning `AlarmFormDialog` into a large `kind`-conditional component,
 * both explicitly rejected. This component mirrors `AlarmFormDialog`'s
 * proven accessible-modal shell (backdrop, `role="dialog"`, the same
 * `getFocusWrapTarget` Tab-trap pattern, Escape-to-close, header/footer
 * structure) — the exact same "separate component, shared pure utilities
 * only, never a shared wrapper component" precedent `DeleteAlarmDialog`
 * already established alongside `AlarmFormDialog` itself. Zero changes
 * were made to `AlarmFormDialog` to build this file.
 *
 * Gathers raw input only — every actual creation/edit decision (message
 * trimming, recurrence validity, the creation/edit-boundary floor) is
 * delegated to `onAdd`/`onUpdate`, which call straight through to the
 * same, unmodified `createScheduledItem`/`updateScheduledItem` Alarm
 * already uses; this component never constructs a `ScheduledItemDefinition`
 * itself, and never mutates `kind` after creation (there is no
 * `kind`-switching UI, by design — a Reminder stays a Reminder).
 */
export function ReminderFormDialog({ mode, initial, hourFormat, localTimeZone, now, onAdd, onUpdate, onClose }: ReminderFormDialogProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const sound = useCompletionSound();

  const todayParts = currentWallTimeParts(localTimeZone, now);
  const initialRemaining =
    initial && initial.recurrence.type === "relative" ? resolveRemainingDurationForEdit(initial.recurrence.targetInstant, now) : null;

  const [message, setMessage] = useState(initial?.label ?? "");
  const [reminderMode, setReminderMode] = useState<ReminderMode>(initial ? reminderModeOf(initial.recurrence) : "at-time");

  const [hour, setHour] = useState<number | null>(
    initial && initial.recurrence.type === "once" ? initial.recurrence.hour : null,
  );
  const [minute, setMinute] = useState<number | null>(
    initial && initial.recurrence.type === "once" ? initial.recurrence.minute : null,
  );
  const [onceDateIso, setOnceDateIso] = useState<string>(() => {
    if (initial && initial.recurrence.type === "once") return formatCalendarDateIso(initial.recurrence.date);
    return formatCalendarDateIso({ year: todayParts.year, month: todayParts.month, day: todayParts.day });
  });

  const [durationValue, setDurationValue] = useState<number | null>(initialRemaining?.value ?? DEFAULT_DURATION_VALUE);
  const [durationUnit, setDurationUnit] = useState<DurationUnit>(initialRemaining?.unit ?? DEFAULT_DURATION_UNIT);

  /**
   * Human-test fix (Round 1) — `durationValue` and `durationUnit` are
   * independent state, so a raw `setDurationUnit` left a numeric value
   * computed under the *old* unit (e.g. "27" from a pre-filled remaining-
   * minutes edit) silently reinterpreted under the new one, producing a
   * duration the user never intended (27 "hours" instead of 1). This
   * dialog — not the generic, presentation-only `DurationInput` — owns
   * the combined semantic change, composing the pure, unit-tested
   * `resolveDurationValueForUnitChange` rather than reimplementing the
   * reset-to-1 rule inline. A same-unit reselection short-circuits before
   * either setter runs — a true no-op, not just an unchanged value — so
   * this never fires on mount/edit-hydration (which sets `durationUnit`
   * via `useState`'s initializer, never through this handler) or on a
   * same-unit re-click.
   */
  function handleDurationUnitChange(nextUnit: DurationUnit) {
    if (nextUnit === durationUnit) return;
    setDurationValue(resolveDurationValueForUnitChange(durationUnit, nextUnit, durationValue));
    setDurationUnit(nextUnit);
  }

  const [soundId, setSoundId] = useState<CompletionSoundId>(initial?.soundId ?? REMINDER_DEFAULT_SOUND_ID);
  const [notify, setNotify] = useState<boolean>(initial?.notify ?? false);
  const [error, setError] = useState<string | null>(null);
  const notificationCapability = useNotificationCapability();

  const soundLabel = COMPLETION_SOUNDS.find((option) => option.id === soundId)?.label ?? "Sound off";

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'),
      );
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
  }, [onClose]);

  /** Identical decision/wiring shape to `AlarmFormDialog`'s own `handleNotifyToggle` — the pure decision (`resolveNotifyToggleIntent`) and the underlying capability hook are both already shared/kind-agnostic; only this thin per-dialog wiring is duplicated, deliberately, rather than extracted into a shared hook for a single ~15-line handler. */
  function handleNotifyToggle(next: boolean) {
    const intent = resolveNotifyToggleIntent(next, notificationCapability.capability);
    if (intent === "set-false") {
      setNotify(false);
      return;
    }
    if (intent === "set-true") {
      setNotify(true);
      return;
    }
    if (intent === "request-permission") {
      notificationCapability.requestPermission().then((result) => {
        setNotify(result === "granted");
      });
      return;
    }
    // "no-op" — see AlarmFormDialog's identical comment: an attempted
    // OFF -> ON while denied does nothing; unsupported never reaches this
    // handler at all (no switch is rendered for it, see below).
  }

  function handleSave() {
    // Same rationale as AlarmFormDialog's own Save handler: a real user
    // gesture that necessarily precedes any future ring, for whichever
    // kind is being saved.
    primeAlarmAudio();

    const trimmedMessage = message.trim();
    if (trimmedMessage.length === 0) {
      setError(ERROR_MESSAGES["empty-label"]);
      return;
    }

    const recurrence =
      reminderMode === "at-time"
        ? buildReminderRecurrenceRule({ mode: "at-time", hour, minute, date: parseCalendarDateIso(onceDateIso) })
        : buildReminderRecurrenceRule({ mode: "duration", durationValue, durationUnit, nowInstant: now });

    if (!recurrence) {
      setError(reminderMode === "at-time" ? "Choose a valid date and time." : "Enter a duration greater than zero.");
      return;
    }

    // Frozen per Phase 7E.1: Reminder always stores ringDuration "once" —
    // no ring-duration UI exists for Reminder to have chosen otherwise.
    const input = { label: trimmedMessage, recurrence, soundId, ringDuration: REMINDER_DEFAULT_RING_DURATION, notify };
    const result = mode === "add" ? onAdd({ kind: "reminder" as const, ...input }) : onUpdate(initial!.id, input);

    if (!result.ok) {
      setError(ERROR_MESSAGES[result.reason] ?? "Something went wrong. Please try again.");
      return;
    }
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/35 p-4 pt-10 sm:items-center sm:pt-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className="flex w-full max-w-md flex-col rounded-2xl border border-border bg-surface shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id={headingId} className="text-base font-semibold text-foreground">
            {mode === "add" ? "Add reminder" : "Edit reminder"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-col gap-5 px-5 py-5">
          <div>
            <label htmlFor="reminder-message" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-foreground-muted">
              Reminder
            </label>
            <input
              id="reminder-message"
              type="text"
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="e.g. Call John"
              maxLength={100}
              autoFocus
              aria-required="true"
              aria-invalid={error === ERROR_MESSAGES["empty-label"] ? "true" : undefined}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-foreground-muted">When</p>
            <div role="group" aria-label="When" className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-background p-1">
              {REMINDER_MODES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setReminderMode(option.id)}
                  aria-pressed={reminderMode === option.id}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    reminderMode === option.id ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {reminderMode === "at-time" ? (
              <div className="mt-3 flex flex-col gap-3">
                <div>
                  <label htmlFor="reminder-once-date" className="mb-1.5 block text-xs text-foreground-muted">
                    Date
                  </label>
                  <input
                    id="reminder-once-date"
                    type="date"
                    value={onceDateIso}
                    onChange={(event) => setOnceDateIso(event.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                  />
                </div>
                <div>
                  <p className="mb-1.5 text-xs text-foreground-muted">Time</p>
                  <TimeInput hour={hour} minute={minute} hourFormat={hourFormat} onChangeHour={setHour} onChangeMinute={setMinute} />
                </div>
              </div>
            ) : (
              <div className="mt-3">
                <p className="mb-1.5 text-xs text-foreground-muted">Duration</p>
                <DurationInput value={durationValue} unit={durationUnit} onChangeValue={setDurationValue} onChangeUnit={handleDurationUnitChange} />
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-foreground-muted">Sound</p>
              <p className="mt-0.5 truncate text-sm text-foreground">{soundLabel}</p>
            </div>
            <ReminderSoundMenu soundId={soundId} onSelect={setSoundId} onPreview={sound.previewSound} onPrime={sound.primeAudio} />
          </div>

          {notificationCapability.capability === "unsupported" ? (
            <div className="rounded-lg border border-border bg-background px-3 py-2.5">
              <p className="text-sm text-foreground">Notify me when this reminder is due</p>
              <p className="mt-1 text-xs text-foreground-muted">
                Browser notifications aren&apos;t supported here — the on-screen alert and sound still work normally.
              </p>
              {notify && (
                <button
                  type="button"
                  onClick={() => setNotify(false)}
                  className="mt-2 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-solid-hover"
                >
                  Turn off for this reminder
                </button>
              )}
            </div>
          ) : (
            <label className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm text-foreground">Notify me when this reminder is due</span>
                <span className="mt-1 block text-xs text-foreground-muted">
                  {notificationCapability.capability === "denied"
                    ? "Browser notifications are blocked — change this in your browser or site settings to enable them."
                    : "Reminder messages may appear in system notifications. Works only while igniWatch is open."}
                </span>
              </span>
              <AlarmEnableSwitch
                checked={notify}
                onCheckedChange={handleNotifyToggle}
                ariaLabel="Notify me when this reminder is due"
                disabled={notificationCapability.isRequesting}
              />
            </label>
          )}

          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-border bg-background px-3 py-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-foreground-muted" aria-hidden="true" />
              <p className="text-sm text-foreground">{error}</p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border px-5 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full px-4 py-2 text-sm font-medium text-foreground-muted transition-colors duration-150 hover:text-foreground"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-full bg-accent-solid px-5 py-2 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
          >
            {mode === "add" ? "Add reminder" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
