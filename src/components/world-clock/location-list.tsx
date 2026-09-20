import type { SavedLocation } from "@/lib/timezone/saved-location";
import type { HourFormat } from "@/lib/timezone/timezone-format";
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
};

// A single divided list (Tailwind's `divide-y`), not a grid of bordered
// cards — an elegant instrument list, not an admin dashboard (see
// docs/UI-UX.md).
export function LocationList({
  locations,
  now,
  hourFormat,
  localTimeZone,
  editMode,
  onRemove,
  onMoveUp,
  onMoveDown,
}: LocationListProps) {
  if (locations.length === 0) {
    return (
      <p className="border-t border-border py-8 text-center text-sm text-foreground-muted">
        No saved locations yet. Use Add City to build your world clock.
      </p>
    );
  }

  return (
    <ul className="divide-y divide-border border-t border-border">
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
          onRemove={onRemove}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
        />
      ))}
    </ul>
  );
}
