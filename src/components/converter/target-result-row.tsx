import { ChevronDown, ChevronUp, X } from "lucide-react";
import type { ConverterTarget } from "@/lib/timezone/converter-target";
import {
  formatDifferenceLabel,
  formatUtcOffsetLabel,
  formatZoneDate,
  formatZoneTime,
  getDayRelationship,
  getDifferenceFromReferenceMinutes,
  getTimeZoneOffsetMinutes,
  type HourFormat,
} from "@/lib/timezone/timezone-format";

type TargetResultRowProps = {
  target: ConverterTarget;
  instant: number;
  sourceTimeZone: string;
  hourFormat: HourFormat;
  editMode: boolean;
  isFirst: boolean;
  isLast: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
};

const DAY_LABEL: Record<"yesterday" | "tomorrow", string> = {
  yesterday: "Previous day",
  tomorrow: "Next day",
};

// Visually related to World Clock's row (same divided-list technique,
// same type scale), but the reference for both the day-relationship and
// the offset difference is the *source* date/zone the user chose — never
// "today" or the browser's Local — per docs/ARCHITECTURE.md.
export function TargetResultRow({
  target,
  instant,
  sourceTimeZone,
  hourFormat,
  editMode,
  isFirst,
  isLast,
  onRemove,
  onMoveUp,
  onMoveDown,
}: TargetResultRowProps) {
  const dayRelationship = getDayRelationship(instant, target.timeZone, sourceTimeZone);
  const dayBadge = dayRelationship === "yesterday" || dayRelationship === "tomorrow" ? DAY_LABEL[dayRelationship] : null;
  const offsetLabel = formatUtcOffsetLabel(getTimeZoneOffsetMinutes(target.timeZone, instant));
  const differenceLabel = formatDifferenceLabel(getDifferenceFromReferenceMinutes(instant, target.timeZone, sourceTimeZone));

  return (
    <li className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0">
        <p className="truncate text-lg font-semibold text-foreground">{target.city}</p>
        <p className="truncate text-sm text-foreground-muted">{target.country}</p>
      </div>

      <div className="flex items-center gap-4 sm:gap-6">
        <div className="sm:text-right">
          <p className="whitespace-nowrap font-display text-2xl tabular-nums tracking-tight text-foreground sm:text-3xl">
            {formatZoneTime(instant, target.timeZone, hourFormat)}
          </p>
          <p className="mt-1 whitespace-nowrap text-sm text-foreground-muted">
            {formatZoneDate(instant, target.timeZone)}
            {dayBadge && (
              <span className="ml-1.5 inline-flex items-center rounded-full border border-border px-1.5 py-0.5 align-middle text-[10px] font-medium uppercase tracking-wide text-foreground">
                {dayBadge}
              </span>
            )}
          </p>
          <p className="mt-1 whitespace-nowrap text-xs text-foreground-muted">
            {offsetLabel} · {differenceLabel}
          </p>
        </div>

        {editMode && (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => onMoveUp(target.id)}
              disabled={isFirst}
              aria-label={`Move ${target.city} up`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onMoveDown(target.id)}
              disabled={isLast}
              aria-label={`Move ${target.city} down`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(target.id)}
              aria-label={`Remove ${target.city}`}
              className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
