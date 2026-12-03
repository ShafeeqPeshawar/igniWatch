"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { SavedLocation } from "@/lib/timezone/saved-location";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { resolveReorderIndex, resolveReorderRowShift, resolveReorderSlot, type RowBox } from "@/lib/dom/reorder-target";
import { LocationRow } from "./location-row";

type LocationListProps = {
  locations: SavedLocation[];
  now: number;
  hourFormat: HourFormat;
  localTimeZone: string;
  editMode: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onMoveTo: (id: string, toIndex: number) => void;
};

type DragState = {
  id: string;
  pointerId: number;
  fromIndex: number;
  /** Row boxes in page coordinates (relative to the list's top), measured when the drag started. */
  rows: RowBox[];
  startPageY: number;
  offsetY: number;
  toIndex: number;
};

// A single divided list (Tailwind's `divide-y`), not a grid of bordered
// cards — an elegant instrument list, not an admin dashboard (see
// docs/UI-UX.md).
//
// Drag-and-drop reordering (edit mode only): each row's grip handle takes
// pointer events (mouse, pen or touch) and captures the pointer. Only the
// grip has `touch-action: none`, so swiping anywhere else on the list
// still scrolls the page. While dragging, the row follows the pointer, the
// other rows slide aside and a dashed accent outline marks the gap where
// it will land; releasing commits through
// `onMoveTo`, which uses the same state + localStorage commit as the
// up/down arrows. Escape or a cancelled pointer puts it back. The arrows
// stay for keyboard users, and the grip itself also answers Arrow Up/Down.
export function LocationList({
  locations,
  now,
  hourFormat,
  localTimeZone,
  editMode,
  onRemove,
  onMoveUp,
  onMoveDown,
  onMoveTo,
}: LocationListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  const startDrag = useCallback(
    (id: string, event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0 || !listRef.current) return;
      const fromIndex = locations.findIndex((location) => location.id === id);
      if (fromIndex === -1) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      const listTop = listRef.current.getBoundingClientRect().top;
      const rows = [...listRef.current.children].map((child) => {
        const rect = child.getBoundingClientRect();
        return { top: rect.top - listTop, bottom: rect.bottom - listTop };
      });
      setDrag({ id, pointerId: event.pointerId, fromIndex, rows, startPageY: event.pageY, offsetY: 0, toIndex: fromIndex });
    },
    [locations],
  );

  const moveDrag = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    setDrag((current) => {
      if (!current || current.pointerId !== event.pointerId) return current;
      const offsetY = event.pageY - current.startPageY;
      const row = current.rows[current.fromIndex];
      const toIndex = resolveReorderIndex(current.rows, current.fromIndex, (row.top + row.bottom) / 2 + offsetY);
      return { ...current, offsetY, toIndex };
    });
  }, []);

  const endDrag = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>, commit: boolean) => {
      if (!drag || drag.pointerId !== event.pointerId) return;
      if (commit && drag.toIndex !== drag.fromIndex) onMoveTo(drag.id, drag.toIndex);
      setDrag(null);
    },
    [drag, onMoveTo],
  );

  // Escape cancels a drag in progress; the grabbing cursor follows the
  // pointer anywhere on the page while a drag is active.
  const isDragging = drag !== null;
  useEffect(() => {
    if (!isDragging) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDrag(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.documentElement.classList.add("cursor-grabbing");
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.documentElement.classList.remove("cursor-grabbing");
    };
  }, [isDragging]);

  // Leaving edit mode (Done) or the list changing ends any drag.
  if (drag && (!editMode || !locations.some((location) => location.id === drag.id))) {
    setDrag(null);
  }

  if (locations.length === 0) {
    return (
      <p className="border-t border-border py-8 text-center text-sm text-foreground-muted">
        No saved locations yet. Use Add City to build your world clock.
      </p>
    );
  }

  const slot = drag ? resolveReorderSlot(drag.rows, drag.fromIndex, drag.toIndex) : null;

  return (
    <div className="relative">
      <ul
        ref={listRef}
        className={`divide-y divide-border border-t border-border ${drag ? "select-none" : ""}`}
      >
        {locations.map((location, index) => (
          <LocationRow
            key={location.id}
            location={location}
            now={now}
            hourFormat={hourFormat}
            localTimeZone={localTimeZone}
            editMode={editMode}
            isFirst={index === 0}
            isLast={index === locations.length - 1}
            dragOffsetY={drag?.id === location.id ? drag.offsetY : null}
            shiftY={drag ? resolveReorderRowShift(drag.rows, index, drag.fromIndex, drag.toIndex) : null}
            onRemove={onRemove}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
            onGripPointerDown={startDrag}
            onGripPointerMove={moveDrag}
            onGripPointerUp={(event) => endDrag(event, true)}
            onGripPointerCancel={(event) => endDrag(event, false)}
          />
        ))}
      </ul>
      {slot !== null && (
        // The gap the row will drop into, outlined in the accent colour
        // beneath the lifted row.
        <div
          aria-hidden="true"
          data-reorder-indicator=""
          className="pointer-events-none absolute -inset-x-3 rounded-xl border-2 border-dashed border-accent/60 bg-accent/5"
          style={{ top: slot.top, height: slot.bottom - slot.top }}
        />
      )}
    </div>
  );
}
