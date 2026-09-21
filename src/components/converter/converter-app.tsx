"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useTimeZoneConverter } from "@/hooks/use-time-zone-converter";
import { MAX_CONVERTER_TARGETS } from "@/lib/timezone/converter-target";
import { SourcePanel } from "./source-panel";
import { ConversionResults } from "./conversion-results";
import { LocationSearchDialog } from "./location-search-dialog";

const CHANGE_SOURCE_TRIGGER_ID = "converter-change-source-trigger";
const ADD_LOCATION_TRIGGER_ID = "converter-add-location-trigger";

// Visual hierarchy, top to bottom: tool identity -> FROM (source + date +
// time, the conversion instrument) -> TO (target results, task-oriented)
// -> SEO content (rendered by the route, not here). See docs/UI-UX.md.
export function ConverterApp() {
  const converter = useTimeZoneConverter();
  const [editMode, setEditMode] = useState(false);
  const [sourceDialogOpen, setSourceDialogOpen] = useState(false);
  const [targetDialogOpen, setTargetDialogOpen] = useState(false);

  const closeSourceDialog = () => {
    setSourceDialogOpen(false);
    document.getElementById(CHANGE_SOURCE_TRIGGER_ID)?.focus();
  };
  const closeTargetDialog = () => {
    setTargetDialogOpen(false);
    document.getElementById(ADD_LOCATION_TRIGGER_ID)?.focus();
  };

  const atLimit = converter.targets.length >= MAX_CONVERTER_TARGETS;

  return (
    <section
      aria-label="Time zone converter"
      className="relative mx-auto flex w-full max-w-3xl flex-col items-center px-6 pb-10 pt-12 sm:pb-12 sm:pt-16"
    >
      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Time Zone Converter</h1>

      <div className="mt-6 w-full">
        <SourcePanel
          source={converter.source}
          resolvedSourceZone={converter.resolvedSourceZone}
          dateIso={converter.dateIso}
          hour={converter.hour}
          minute={converter.minute}
          hourFormat={converter.hourFormat}
          onOpenSourcePicker={() => setSourceDialogOpen(true)}
          onChangeDate={converter.setDateIso}
          onChangeHour={converter.setHour}
          onChangeMinute={converter.setMinute}
          onToday={converter.setToday}
          onTomorrow={converter.setTomorrow}
          onNow={converter.setNow}
          onChangeHourFormat={converter.setHourFormat}
        />
      </div>

      <div className="mt-8 w-full border-t border-border pt-6">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-baseline gap-2">
            <p className="text-xs font-medium uppercase tracking-wide text-accent">To</p>
            {converter.targets.length > 0 && (
              <p className="text-xs text-foreground-muted">
                {converter.targets.length} of {MAX_CONVERTER_TARGETS}
              </p>
            )}
          </div>
          {converter.targets.length > 0 && (
            <button
              type="button"
              onClick={() => setEditMode((value) => !value)}
              aria-pressed={editMode}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 ${
                editMode
                  ? "border-accent-solid bg-accent-solid text-white"
                  : "border-border text-foreground-muted hover:border-accent/40 hover:text-foreground"
              }`}
            >
              {editMode ? "Done" : "Edit"}
            </button>
          )}
        </div>

        <div className="mt-3 w-full">
          <ConversionResults
            isComplete={converter.isComplete}
            resolution={converter.resolution}
            resolvedSourceZone={converter.resolvedSourceZone}
            hourFormat={converter.hourFormat}
            ambiguityChoiceIndex={converter.ambiguityChoiceIndex}
            onChooseAmbiguous={converter.chooseAmbiguousCandidate}
            onUseNextValidTime={converter.applyNonexistentCorrection}
            targets={converter.targets}
            resolvedInstant={converter.resolvedInstant}
            editMode={editMode}
            onRemove={converter.removeTargetCity}
            onMoveUp={converter.moveTargetCityUp}
            onMoveDown={converter.moveTargetCityDown}
          />
        </div>

        <button
          type="button"
          id={ADD_LOCATION_TRIGGER_ID}
          onClick={() => setTargetDialogOpen(true)}
          className="mt-4 inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-accent-solid px-3.5 text-xs font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Location
        </button>
      </div>

      {sourceDialogOpen && (
        <LocationSearchDialog
          heading="Change Source"
          hourFormat={converter.hourFormat}
          includeLocalOption
          onSelectLocal={converter.selectLocalSource}
          isDisabled={(entry) => converter.source.kind === "city" && converter.source.cityId === entry.id}
          disabledLabel="Current source"
          onSelect={converter.selectCitySource}
          closeOnSelect
          onClose={closeSourceDialog}
        />
      )}

      {targetDialogOpen && (
        <LocationSearchDialog
          heading="Add Location"
          hourFormat={converter.hourFormat}
          isDisabled={(entry) => converter.targets.some((target) => target.cityId === entry.id)}
          disabledLabel="Already added"
          limitReached={atLimit}
          limitMessage={`You've added the maximum of ${MAX_CONVERTER_TARGETS} locations. Remove one to add another.`}
          onSelect={(entry) => converter.addTargetCity(entry)}
          closeOnSelect={false}
          onClose={closeTargetDialog}
        />
      )}

      {/* Discrete structural announcements only — never per-keystroke or per-result. See docs/ACCESSIBILITY.md. */}
      <p className="sr-only" role="status" aria-live="polite">
        {converter.announcement}
      </p>
    </section>
  );
}
