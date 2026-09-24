import { AlertCircle, Pencil, Trash2 } from "lucide-react";
import type { ScheduledItemDefinition } from "@/lib/scheduling/scheduled-item";
import { formatAlarmDisplayTime, formatNextOccurrenceDayLabel, formatRecurrenceSummary, resolveMissedOccurrenceForDisplay } from "@/lib/scheduling/presentation";
import { getNextOccurrence } from "@/lib/scheduling/occurrence";
import { resolveItemOccurrence } from "@/lib/scheduling/due-resolution";
import { formatZoneTime, type HourFormat } from "@/lib/timezone/timezone-format";
import { useActiveOccurrenceKeys } from "@/hooks/use-active-occurrence-keys";
import { AlarmEnableSwitch } from "./alarm-enable-switch";

type AlarmRowProps = {
  alarm: ScheduledItemDefinition;
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  onToggleEnabled: (id: string, enabled: boolean) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  /** Phase 7D.1 — acknowledges the displayed missed occurrence via the same primitive Dismiss already uses (`useAlarms.acknowledgeOccurrence`), so it never resurfaces. */
  onClearMissed: (id: string, occurrenceKey: string) => void;
};

export function AlarmRow({ alarm, now, hourFormat, localTimeZone, onToggleEnabled, onEdit, onDelete, onClearMissed }: AlarmRowProps) {
  const heroTime = formatAlarmDisplayTime(alarm, now, localTimeZone, hourFormat);
  const recurrenceLabel = formatRecurrenceSummary(alarm.recurrence);
  const nextOccurrence = alarm.enabled ? getNextOccurrence(alarm, now - 1, localTimeZone) : { status: "none" as const };
  // Day only, never the time again — heroTime already shows the exact
  // next-occurrence time; repeating it here would be the same fact twice
  // in one row (Phase 7C1 populated-review refinement).
  const nextOccurrenceDayLabel =
    nextOccurrence.status === "occurrence" ? formatNextOccurrenceDayLabel(nextOccurrence.instant, now, localTimeZone) : null;
  const metadataLabel = nextOccurrenceDayLabel ? `${recurrenceLabel} · ${nextOccurrenceDayLabel}` : recurrenceLabel;

  const switchLabel = alarm.label ? `${alarm.label}, ${heroTime}` : `Alarm at ${heroTime}`;

  // Phase 7D.1 — derived-only missed classification: reuses the exact
  // same pure resolveItemOccurrence the ringing runtime itself calls via
  // resolveDueItems, never a second missed-calculation algorithm. Its own
  // enabled/lastHandledOccurrenceKey/grace-window gating already
  // guarantees a disabled alarm, a still-within-grace ("due") occurrence,
  // or an already-Dismissed/Cleared one never renders anything here.
  //
  // Phase 7D.1 fix: schedule classification alone isn't enough — an
  // occurrence stays active in the ringing runtime (visible on the global
  // surface, Dismiss-only) until explicit Dismiss, even after the resolver
  // starts reporting it "missed" past the 5-minute grace window (an
  // approved, unchanged 7C2 invariant: the grace window gates activation,
  // never expires an already-active session). resolveMissedOccurrenceForDisplay
  // suppresses the row's Missed presentation whenever this occurrenceKey is
  // still present in the read-only activeOccurrenceKeys mirror, so the row
  // and the global surface can never disagree about the same occurrence.
  const activeOccurrenceKeys = useActiveOccurrenceKeys();
  const scheduleResolution = resolveItemOccurrence(alarm, now, localTimeZone);
  const missedResolution = resolveMissedOccurrenceForDisplay(scheduleResolution, activeOccurrenceKeys);
  const missedIndicator = missedResolution && (
    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="inline-flex items-center gap-1 text-xs font-medium text-foreground-muted">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        Missed · {formatZoneTime(missedResolution.occurrenceInstant, localTimeZone, hourFormat)}
      </span>
      <button
        type="button"
        onClick={() => onClearMissed(alarm.id, missedResolution.occurrenceKey)}
        aria-label={`Clear missed alarm for ${switchLabel}`}
        className="text-xs font-medium text-accent transition-colors duration-150 hover:text-accent-solid-hover"
      >
        Clear
      </button>
    </div>
  );

  return (
    <li className="py-5">
      {/*
        Mobile (below sm) — Phase 7C1 mobile-row refinement. A dedicated,
        purpose-built composition rather than reusing the desktop markup
        at a smaller size: a primary line (switch + time, Edit/Delete)
        reads as one identity, with label/recurrence/day as a secondary
        block indented to sit directly under the time — not a detached
        footer spanning the full row width. Deliberately duplicated from
        the desktop block below (rather than reshaped via responsive
        classes on shared markup) so the human-approved desktop layout
        can stay byte-for-byte untouched while this composition diverges
        structurally, not just visually.
      */}
      <div className="sm:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <AlarmEnableSwitch
              checked={alarm.enabled}
              onCheckedChange={(next) => onToggleEnabled(alarm.id, next)}
              ariaLabel={`${alarm.enabled ? "Disable" : "Enable"} ${switchLabel}`}
            />
            <p
              className={`whitespace-nowrap font-display text-2xl tabular-nums tracking-tight ${
                alarm.enabled ? "text-foreground" : "text-foreground-muted"
              }`}
            >
              {heroTime}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(alarm.id)}
              aria-label={`Edit ${switchLabel}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(alarm.id)}
              aria-label={`Delete ${switchLabel}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Indented by the switch's own width + the primary line's gap, so the label/recurrence sit under the time, not under the switch. */}
        <div className="mt-1 flex items-start gap-3">
          <div className="w-12 shrink-0" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            {alarm.label && <p className="truncate text-sm text-foreground">{alarm.label}</p>}
            <p className={`truncate text-xs text-foreground-muted ${alarm.label ? "mt-0.5" : ""}`}>{metadataLabel}</p>
            {missedIndicator}
          </div>
        </div>
      </div>

      {/* Desktop (sm and above) — unchanged, human-approved layout. */}
      <div className="hidden sm:flex sm:items-center sm:gap-4">
        <div className="flex items-center gap-4">
          <AlarmEnableSwitch
            checked={alarm.enabled}
            onCheckedChange={(next) => onToggleEnabled(alarm.id, next)}
            ariaLabel={`${alarm.enabled ? "Disable" : "Enable"} ${switchLabel}`}
          />
          <div className="min-w-0">
            <p
              className={`whitespace-nowrap font-display text-2xl tabular-nums tracking-tight sm:text-3xl ${
                alarm.enabled ? "text-foreground" : "text-foreground-muted"
              }`}
            >
              {heroTime}
            </p>
            {alarm.label && <p className="mt-0.5 truncate text-sm text-foreground">{alarm.label}</p>}
            {missedIndicator}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-1 sm:justify-start sm:gap-4">
          <p className="whitespace-nowrap text-xs text-foreground-muted">{metadataLabel}</p>

          <div className="flex shrink-0 items-center gap-1 sm:ml-auto">
            <button
              type="button"
              onClick={() => onEdit(alarm.id)}
              aria-label={`Edit ${switchLabel}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              id={`alarm-delete-trigger-${alarm.id}`}
              onClick={() => onDelete(alarm.id)}
              aria-label={`Delete ${switchLabel}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
            >
              <Trash2 className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
