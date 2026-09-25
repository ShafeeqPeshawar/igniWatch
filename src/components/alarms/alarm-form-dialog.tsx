"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import { TimeInput } from "@/components/converter/time-input";
import { SoundMenu } from "@/components/audio/sound-menu";
import { useCompletionSound } from "@/hooks/use-completion-sound";
import { primeAlarmAudio } from "@/hooks/use-alarm-audio-bridge";
import { useNotificationCapability } from "@/hooks/use-notification-capability";
import { resolveNotifyToggleIntent } from "@/lib/notifications/notification-capability";
import { getFocusWrapTarget } from "@/hooks/use-focus-view";
import { WEEKDAY_ORDER, type ScheduledItemDefinition, type Weekday } from "@/lib/scheduling/scheduled-item";
import type { AddAlarmResult, UpdateAlarmInListResult } from "@/lib/scheduling/alarm-list";
import type { CreateScheduledItemInput, UpdateScheduledItemInput } from "@/lib/scheduling/occurrence";
import {
  buildRecurrenceRule,
  customDaysOf,
  formatCalendarDateIso,
  parseCalendarDateIso,
  recurrenceModeOf,
  type RecurrenceMode,
} from "@/lib/scheduling/alarm-form";
import { COMPLETION_SOUNDS, DEFAULT_COMPLETION_SOUND, type CompletionSoundId } from "@/lib/audio/completion-sounds";
import { DEFAULT_RING_DURATION, RING_DURATIONS, type RingDurationId } from "@/lib/audio/alarm-schedule";
import { currentWallTimeParts } from "@/lib/timezone/wall-time";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { AlarmEnableSwitch } from "./alarm-enable-switch";

const RECURRENCE_MODES: ReadonlyArray<{ id: RecurrenceMode; label: string }> = [
  { id: "once", label: "Once" },
  { id: "daily", label: "Daily" },
  { id: "weekdays", label: "Weekdays" },
  { id: "custom", label: "Custom" },
];

const WEEKDAY_SHORT_LETTERS: Record<Weekday, string> = {
  mon: "Mo",
  tue: "Tu",
  wed: "We",
  thu: "Th",
  fri: "Fr",
  sat: "Sa",
  sun: "Su",
};

const ERROR_MESSAGES: Record<string, string> = {
  "invalid-recurrence": "Choose a valid time and day.",
  "occurrence-before-creation": "That time has already passed. Choose a time in the future.",
  "empty-label": "Something went wrong. Please try again.",
  "not-found": "This alarm no longer exists.",
};

type AlarmFormDialogProps = {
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
 * The Add/Edit Alarm dialog — same accessible modal shell as
 * `LocationSearchDialog` (backdrop click-to-close, Escape, a manual Tab
 * trap via `getFocusWrapTarget`). Gathers raw input only; every actual
 * creation/edit decision (label trimming, recurrence validity, the
 * creation/edit-boundary floor) is delegated to `onAdd`/`onUpdate`, which
 * call straight through to `createScheduledItem`/`updateScheduledItem` —
 * this component never constructs a `ScheduledItemDefinition` itself.
 */
export function AlarmFormDialog({ mode, initial, hourFormat, localTimeZone, now, onAdd, onUpdate, onClose }: AlarmFormDialogProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const sound = useCompletionSound();

  const todayParts = currentWallTimeParts(localTimeZone, now);

  const [label, setLabel] = useState(initial?.label ?? "");
  const [hour, setHour] = useState<number | null>(
    initial && initial.recurrence.type !== "relative" ? initial.recurrence.hour : null,
  );
  const [minute, setMinute] = useState<number | null>(
    initial && initial.recurrence.type !== "relative" ? initial.recurrence.minute : null,
  );
  const [recurrenceMode, setRecurrenceMode] = useState<RecurrenceMode>(initial ? recurrenceModeOf(initial.recurrence) : "daily");
  const [customDays, setCustomDays] = useState<Weekday[]>(initial ? customDaysOf(initial.recurrence) : []);
  const [onceDateIso, setOnceDateIso] = useState<string>(() => {
    if (initial && initial.recurrence.type === "once") return formatCalendarDateIso(initial.recurrence.date);
    return formatCalendarDateIso({ year: todayParts.year, month: todayParts.month, day: todayParts.day });
  });
  const [soundId, setSoundId] = useState<CompletionSoundId>(initial?.soundId ?? DEFAULT_COMPLETION_SOUND);
  const [ringDuration, setRingDuration] = useState<RingDurationId>(initial?.ringDuration ?? DEFAULT_RING_DURATION);
  const [notify, setNotify] = useState<boolean>(initial?.notify ?? false);
  const [error, setError] = useState<string | null>(null);
  const notificationCapability = useNotificationCapability();

  const soundLabel = COMPLETION_SOUNDS.find((option) => option.id === soundId)?.label ?? "Alarm";
  const ringDurationLabel = RING_DURATIONS.find((option) => option.id === ringDuration)?.label ?? "30 sec";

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

  function toggleCustomDay(day: Weekday) {
    setCustomDays((days) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day]));
  }

  /**
   * Phase 7D.2 — the decision itself (`resolveNotifyToggleIntent`) is pure
   * and directly tested; this handler only executes it. `"request-permission"`
   * is the one branch that performs a real side effect — calling
   * `requestPermission()` from this exact click (a genuine user gesture,
   * never mount/load/save/reconciliation) — and only ever sets the
   * preference true if that request actually resolves `"granted"`.
   */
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
    // "no-op" — an attempted OFF -> ON while denied (unsupported never
    // reaches this handler at all — no switch is rendered for it, see the
    // notify section below). No request, no state change; the switch's
    // `checked` prop never moves since `notify` was never set, and the
    // adjacent "blocked" explanation already stays visible either way.
  }

  function handleSave() {
    // Phase 7C2.4 — best-effort priming of the shared calendar-alarm
    // AudioContext, unconditional (regardless of soundId/enabled state,
    // before validation) — this click is a real user gesture that
    // necessarily precedes any future ring. Never blocks save/close:
    // primeAlarmAudio() itself never throws.
    primeAlarmAudio();

    const recurrence = buildRecurrenceRule({
      mode: recurrenceMode,
      hour,
      minute,
      onceDate: parseCalendarDateIso(onceDateIso),
      customDays,
    });

    if (!recurrence) {
      setError(recurrenceMode === "custom" && customDays.length === 0 ? "Choose at least one day." : "Choose a valid time.");
      return;
    }

    const input = { label, recurrence, soundId, ringDuration, notify };
    const result = mode === "add" ? onAdd({ kind: "alarm" as const, ...input }) : onUpdate(initial!.id, input);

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
            {mode === "add" ? "Add alarm" : "Edit alarm"}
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
            <p className="mb-2 text-center text-xs font-medium uppercase tracking-wide text-foreground-muted">Time</p>
            <div className="flex justify-center">
              <TimeInput
                hour={hour}
                minute={minute}
                hourFormat={hourFormat}
                onChangeHour={setHour}
                onChangeMinute={setMinute}
                autoFocus
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium uppercase tracking-wide text-foreground-muted">Repeat</p>
            <div
              role="group"
              aria-label="Repeat"
              className="inline-flex flex-wrap items-center gap-1 rounded-full border border-border bg-background p-1"
            >
              {RECURRENCE_MODES.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setRecurrenceMode(option.id)}
                  aria-pressed={recurrenceMode === option.id}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    recurrenceMode === option.id ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {recurrenceMode === "once" && (
              <div className="mt-3">
                <label htmlFor="alarm-once-date" className="mb-1.5 block text-xs text-foreground-muted">
                  Date
                </label>
                <input
                  id="alarm-once-date"
                  type="date"
                  value={onceDateIso}
                  onChange={(event) => setOnceDateIso(event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
                />
              </div>
            )}

            {recurrenceMode === "custom" && (
              <div role="group" aria-label="Repeat on" className="mt-3 flex flex-wrap gap-1.5">
                {WEEKDAY_ORDER.map((day) => {
                  const isSelected = customDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleCustomDay(day)}
                      aria-pressed={isSelected}
                      className={`h-9 w-9 rounded-full border text-xs font-medium transition-colors duration-150 ${
                        isSelected
                          ? "border-accent-solid bg-accent-solid text-white"
                          : "border-border text-foreground-muted hover:border-accent/40 hover:text-foreground"
                      }`}
                    >
                      {WEEKDAY_SHORT_LETTERS[day]}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <label htmlFor="alarm-label" className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-foreground-muted">
              Label <span className="normal-case text-foreground-muted/70">(optional)</span>
            </label>
            <input
              id="alarm-label"
              type="text"
              value={label}
              onChange={(event) => setLabel(event.target.value)}
              placeholder="e.g. Morning workout"
              maxLength={100}
              className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-background px-3 py-2.5">
            <div className="flex min-w-0 flex-1 items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wide text-foreground-muted">Sound</p>
                <p className="mt-0.5 truncate text-sm text-foreground">{soundLabel}</p>
              </div>
              <div className="min-w-0 text-right">
                <p className="text-[11px] font-medium uppercase tracking-wide text-foreground-muted">Ring duration</p>
                <p className="mt-0.5 truncate text-sm text-foreground">{ringDurationLabel}</p>
              </div>
            </div>
            <SoundMenu
              soundId={soundId}
              onSelect={setSoundId}
              onPreview={sound.previewSound}
              ringDuration={ringDuration}
              onSelectRingDuration={setRingDuration}
              onPrime={sound.primeAudio}
            />
          </div>

          {notificationCapability.capability === "unsupported" ? (
            <div className="rounded-lg border border-border bg-background px-3 py-2.5">
              <p className="text-sm text-foreground">Notify me when this alarm rings</p>
              <p className="mt-1 text-xs text-foreground-muted">
                Browser notifications aren&apos;t supported here — the on-screen alert and sound still work normally.
              </p>
              {/* Phase 7D.2 correction — the persisted per-alarm preference
                  is the user's own data; an unsupported browser can't offer
                  a working toggle, but must still let them explicitly clear
                  a previously-set true (e.g. saved from a supporting
                  browser) rather than only ever showing it as permanently
                  stuck. Shown only when there is something to turn off. */}
              {notify && (
                <button
                  type="button"
                  onClick={() => setNotify(false)}
                  className="mt-2 text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-solid-hover"
                >
                  Turn off for this alarm
                </button>
              )}
            </div>
          ) : (
            <label className="flex items-center justify-between gap-4 rounded-lg border border-border bg-background px-3 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm text-foreground">Notify me when this alarm rings</span>
                <span className="mt-1 block text-xs text-foreground-muted">
                  {notificationCapability.capability === "denied"
                    ? "Browser notifications are blocked — change this in your browser or site settings to enable them."
                    : "Alarm labels may appear in system notifications. Works only while igniWatch is open."}
                </span>
              </span>
              {/* Phase 7D.2 correction — denied must not blanket-disable
                  the switch: resolveNotifyToggleIntent already correctly
                  permits ON -> OFF (always) while blocking OFF -> ON while
                  denied ("no-op", no request, no visible change, since the
                  switch is a fully controlled component driven only by the
                  `notify` prop — an attempted-but-refused ON never even
                  momentarily renders on). Only an in-flight permission
                  request still disables the control. */}
              <AlarmEnableSwitch
                checked={notify}
                onCheckedChange={handleNotifyToggle}
                ariaLabel="Notify me when this alarm rings"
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
            {mode === "add" ? "Add alarm" : "Save changes"}
          </button>
        </div>
      </div>
    </div>
  );
}
