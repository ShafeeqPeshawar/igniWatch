import type { ConverterTarget } from "@/lib/timezone/converter-target";
import type { HourFormat } from "@/lib/timezone/timezone-format";
import { MAX_SUPPORTED_YEAR, MIN_SUPPORTED_YEAR, type ResolvedCandidate, type WallTimeResolution } from "@/lib/timezone/wall-time";
import { AmbiguousChoice } from "./ambiguous-choice";
import { NonexistentNotice } from "./nonexistent-notice";
import { TargetResultRow } from "./target-result-row";

type ConversionResultsProps = {
  isComplete: boolean;
  resolution: WallTimeResolution | null;
  resolvedSourceZone: string;
  hourFormat: HourFormat;
  ambiguityChoiceIndex: number | null;
  onChooseAmbiguous: (index: number) => void;
  onUseNextValidTime: () => void;
  targets: ConverterTarget[];
  resolvedInstant: { instant: number; offsetMinutes: number } | null;
  editMode: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
};

const INVALID_MESSAGE: Record<string, string> = {
  "bad-date": "Enter a valid calendar date.",
  "bad-time": "Enter a valid time.",
  "bad-zone": "That time zone isn't recognized — try choosing a city from search.",
  "out-of-supported-range": `This converter supports dates from ${MIN_SUPPORTED_YEAR} through ${MAX_SUPPORTED_YEAR}.`,
};

function TargetList({
  targets,
  instant,
  sourceTimeZone,
  hourFormat,
  editMode,
  onRemove,
  onMoveUp,
  onMoveDown,
}: {
  targets: ConverterTarget[];
  instant: number;
  sourceTimeZone: string;
  hourFormat: HourFormat;
  editMode: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
}) {
  if (targets.length === 0) {
    return (
      <p className="border-t border-border py-8 text-center text-sm text-foreground-muted">
        No target locations yet. Use Add Location to see conversions.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border border-t border-border">
      {targets.map((target, index) => (
        <TargetResultRow
          key={target.id}
          target={target}
          instant={instant}
          sourceTimeZone={sourceTimeZone}
          hourFormat={hourFormat}
          editMode={editMode}
          isFirst={index === 0}
          isLast={index === targets.length - 1}
          onRemove={onRemove}
          onMoveUp={onMoveUp}
          onMoveDown={onMoveDown}
        />
      ))}
    </ul>
  );
}

// Orchestrates the five states this tool can be in: incomplete input,
// invalid input, an exact result, an ambiguous DST choice (never
// pre-decided — see AmbiguousChoice), and a nonexistent DST notice. Never
// shows a stale result from a previous, now-superseded input — see
// use-time-zone-converter.ts, which clears the ambiguity choice on every
// source/date/time change.
export function ConversionResults({
  isComplete,
  resolution,
  resolvedSourceZone,
  hourFormat,
  ambiguityChoiceIndex,
  onChooseAmbiguous,
  onUseNextValidTime,
  targets,
  resolvedInstant,
  editMode,
  onRemove,
  onMoveUp,
  onMoveDown,
}: ConversionResultsProps) {
  if (!isComplete || resolution === null) {
    return (
      <p className="border-t border-border py-8 text-center text-sm text-foreground-muted">
        Enter a complete date and time to see conversions.
      </p>
    );
  }

  if (resolution.status === "invalid") {
    return (
      <p className="border-t border-border py-8 text-center text-sm text-foreground-muted">
        {INVALID_MESSAGE[resolution.reason] ?? "Enter a valid date and time."}
      </p>
    );
  }

  if (resolution.status === "nonexistent") {
    return (
      <div className="mt-4 w-full">
        <NonexistentNotice
          resolution={resolution}
          timeZone={resolvedSourceZone}
          hourFormat={hourFormat}
          onUseNextValidTime={onUseNextValidTime}
        />
      </div>
    );
  }

  if (resolution.status === "ambiguous") {
    const candidates: ResolvedCandidate[] = resolution.candidates;
    return (
      <div className="mt-4 flex w-full flex-col gap-4">
        <AmbiguousChoice
          candidates={candidates}
          timeZone={resolvedSourceZone}
          hourFormat={hourFormat}
          selectedIndex={ambiguityChoiceIndex}
          onChoose={onChooseAmbiguous}
        />
        {resolvedInstant ? (
          <TargetList
            targets={targets}
            instant={resolvedInstant.instant}
            sourceTimeZone={resolvedSourceZone}
            hourFormat={hourFormat}
            editMode={editMode}
            onRemove={onRemove}
            onMoveUp={onMoveUp}
            onMoveDown={onMoveDown}
          />
        ) : (
          <p className="text-center text-sm text-foreground-muted">Choose an occurrence above to see conversions.</p>
        )}
      </div>
    );
  }

  // exact
  if (!resolvedInstant) return null;
  return (
    <TargetList
      targets={targets}
      instant={resolvedInstant.instant}
      sourceTimeZone={resolvedSourceZone}
      hourFormat={hourFormat}
      editMode={editMode}
      onRemove={onRemove}
      onMoveUp={onMoveUp}
      onMoveDown={onMoveDown}
    />
  );
}
