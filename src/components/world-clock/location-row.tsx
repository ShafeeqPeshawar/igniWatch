import type { KeyboardEvent, PointerEvent as ReactPointerEvent } from "react";
import { ChevronDown, ChevronUp, GripVertical, X } from "lucide-react";
import type { SavedLocation } from "@/lib/timezone/saved-location";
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

type LocationRowProps = {
  location: SavedLocation;
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  editMode: boolean;
  isFirst: boolean;
  isLast: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  /** This row's drag offset in px while it is being dragged; null otherwise. */
  dragOffsetY?: number | null;
  /** While another row is dragged: how far this row slides to open the landing gap. Null when no drag is active. */
  shiftY?: number | null;
  onGripPointerDown?: (id: string, event: ReactPointerEvent<HTMLButtonElement>) => void;
  onGripPointerMove?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onGripPointerUp?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
  onGripPointerCancel?: (event: ReactPointerEvent<HTMLButtonElement>) => void;
};

const DAY_LABEL: Record<"yesterday" | "tomorrow", string> = {
  yesterday: "Yesterday",
  tomorrow: "Tomorrow",
};

// All time-zone math goes through lib/timezone's tested utilities —
// nothing here computes an offset or a day relationship itself. "Today"
// deliberately has no badge (it's the normal state); only a genuine
// Yesterday/Tomorrow gets one, and it reads as text, not colour, so it
// isn't the only cue (see docs/ACCESSIBILITY.md).
export function LocationRow({
  location,
  now,
  hourFormat,
  localTimeZone,
  editMode,
  isFirst,
  isLast,
  onRemove,
  onMoveUp,
  onMoveDown,
  dragOffsetY = null,
  shiftY = null,
  onGripPointerDown,
  onGripPointerMove,
  onGripPointerUp,
  onGripPointerCancel,
}: LocationRowProps) {
  const isDragging = dragOffsetY !== null;
  // The grip also answers Arrow Up/Down, the same moves as the arrow buttons.
  const onGripKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowUp" && !isFirst) {
      event.preventDefault();
      onMoveUp(location.id);
    } else if (event.key === "ArrowDown" && !isLast) {
      event.preventDefault();
      onMoveDown(location.id);
    }
  };
  const isReady = now > 0;
  const dayRelationship = isReady ? getDayRelationship(now, location.timeZone, localTimeZone) : "today";
  const dayBadge = dayRelationship === "yesterday" || dayRelationship === "tomorrow" ? DAY_LABEL[dayRelationship] : null;
  const offsetLabel = isReady ? formatUtcOffsetLabel(getTimeZoneOffsetMinutes(location.timeZone, now)) : "";
  const differenceLabel = isReady
    ? formatDifferenceLabel(getDifferenceFromReferenceMinutes(now, location.timeZone, localTimeZone))
    : "";

  return (
    <li
      data-location-id={location.id}
      // While dragged, the row lifts (surface, shadow, above its
      // neighbours) and follows the pointer. Its neighbours slide aside
      // (animated) to open the gap it will drop into; when the drag ends
      // the shift and the transition are removed in the same render, so
      // the committed order appears without a second animation.
      style={
        isDragging
          ? { transform: `translateY(${dragOffsetY}px)` }
          : shiftY
            ? { transform: `translateY(${shiftY}px)` }
            : undefined
      }
      className={`flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 ${
        isDragging
          ? "relative z-10 -mx-3 rounded-xl bg-surface px-3 shadow-lg ring-1 ring-border"
          : shiftY !== null
            ? "transition-transform duration-150 ease-out motion-reduce:transition-none"
            : ""
      }`}
    >
      <div className="flex min-w-0 items-center gap-2">
        {editMode && (
          <button
            type="button"
            aria-label={`Drag to reorder ${location.city}`}
            title="Drag to reorder"
            onPointerDown={(event) => onGripPointerDown?.(location.id, event)}
            onPointerMove={onGripPointerMove}
            onPointerUp={onGripPointerUp}
            onPointerCancel={onGripPointerCancel}
            onKeyDown={onGripKeyDown}
            // touch-none on the grip only: dragging here moves the row,
            // swiping anywhere else still scrolls the page.
            className={`inline-flex h-11 w-8 shrink-0 touch-none items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground ${
              isDragging ? "cursor-grabbing text-foreground" : "cursor-grab"
            }`}
          >
            <GripVertical className="h-5 w-5" aria-hidden="true" />
          </button>
        )}
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-foreground">{location.city}</p>
          <p className="truncate text-sm text-foreground-muted">{location.country}</p>
        </div>
      </div>

      {/* Phones (below sm): the edit controls get their own row under the
          time (flex-wrap + a full-width controls group), right-aligned
          with the list, so they never push past its edge; the date may
          wrap before its Yesterday/Tomorrow badge for the same reason.
          DOM order already matches this visual order (time, then
          controls), so keyboard focus follows it. From sm up: one row,
          time then controls, as before. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:flex-nowrap sm:gap-6">
        <div className="min-w-0 sm:text-right">
          <p className="whitespace-nowrap font-display text-2xl tabular-nums tracking-tight text-foreground sm:text-3xl">
            {isReady ? formatZoneTime(now, location.timeZone, hourFormat) : "--:--"}
          </p>
          <p className="mt-1 text-sm text-foreground-muted sm:whitespace-nowrap">
            {isReady ? formatZoneDate(now, location.timeZone) : ""}
            {dayBadge && (
              <span className="ml-1.5 inline-block whitespace-nowrap rounded-full border border-border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-foreground-muted">
                {dayBadge}
              </span>
            )}
          </p>
          {isReady && (
            <p className="mt-1 whitespace-nowrap text-xs text-foreground-muted">
              {offsetLabel} · {differenceLabel}
            </p>
          )}
        </div>

        {editMode && (
          <div className="flex w-full shrink-0 items-center justify-end gap-1 sm:w-auto">
            <button
              type="button"
              onClick={() => onMoveUp(location.id)}
              disabled={isFirst}
              aria-label={`Move ${location.city} up`}
              className="inline-flex h-10 w-10 items-center sm:h-8 sm:w-8 justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onMoveDown(location.id)}
              disabled={isLast}
              aria-label={`Move ${location.city} down`}
              className="inline-flex h-10 w-10 items-center sm:h-8 sm:w-8 justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground disabled:pointer-events-none disabled:opacity-30"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onRemove(location.id)}
              aria-label={`Remove ${location.city}`}
              className="inline-flex h-10 w-10 items-center sm:h-8 sm:w-8 justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
    </li>
  );
}
