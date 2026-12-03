"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useWorldClock } from "@/hooks/use-world-clock";
import { useWorldClockDisplayMode } from "@/hooks/use-world-clock-display-mode";
import { useWorldClockAnalogFace } from "@/hooks/use-world-clock-analog-face";
import { useWorldClockAnalogAccent } from "@/hooks/use-world-clock-analog-accent";
import { LocalClockHero } from "./local-clock-hero";
import { AnalogLocalClock } from "./analog-local-clock";
import { LocalHeroModeToggle } from "./local-hero-mode-toggle";
import { LocationList } from "./location-list";
import { HourFormatToggle } from "./hour-format-toggle";
import { AddCitySearch } from "./add-city-search";
import { AnalogFaceSelector } from "@/components/analog/analog-face-selector";
import { AnalogAccentSelector } from "@/components/analog/analog-accent-selector";
import { ToolTitle } from "@/components/ui/tool-title";

const ADD_CITY_TRIGGER_ID = "add-city-trigger";

// Visual hierarchy, top to bottom: World Clock identity -> display
// settings -> Local hero -> Add City -> saved locations -> SEO content
// (rendered by the route, not here) — see docs/UI-UX.md.
export function WorldClockApp() {
  const worldClock = useWorldClock();
  const displayMode = useWorldClockDisplayMode();
  const analogFace = useWorldClockAnalogFace();
  const analogAccent = useWorldClockAnalogAccent();
  const [editMode, setEditMode] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  const handleCloseSearch = () => {
    setSearchOpen(false);
    document.getElementById(ADD_CITY_TRIGGER_ID)?.focus();
  };

  return (
    <section
      aria-label="World clock"
      className="relative mx-auto flex w-full max-w-3xl flex-col items-center px-6 pb-10 pt-12 sm:pb-12 sm:pt-16"
    >
      <ToolTitle>World Clock</ToolTitle>

      {/* Settings sit above the clock, centred under the heading, the same
          placement and spacing as the Stopwatch's settings (mt-4, rows
          gap-2): display settings (Digital/Analog, analog face, 12h/24h,
          Edit/Done) first, then the quieter analog Accent row. Every
          control keeps its own visibility rule: Face and Accent only in
          analog mode, Edit/Done only when there are saved cities. Add City
          is not part of this group; it has its own row below the clock. */}
      <div className="mt-4 flex flex-col items-center gap-2">
        <div className="flex flex-wrap items-center justify-center gap-2">
          <LocalHeroModeToggle mode={displayMode.mode} onChange={displayMode.setMode} />
          {/* Below sm the face selector takes its own centred line (it is
              too wide to share one), in its natural DOM position: Digital/
              Analog, then the face selector, then 12h/24h + Edit. No CSS
              `order`, so keyboard focus follows the visual order at every
              width. From sm up it sits beside Digital/Analog in one row,
              as on the Stopwatch. */}
          {displayMode.mode === "analog" && (
            <div className="flex basis-full justify-center sm:basis-auto">
              <AnalogFaceSelector face={analogFace.face} onChange={analogFace.setFace} ariaLabel="World Clock analog face" />
            </div>
          )}
          <HourFormatToggle value={worldClock.hourFormat} onChange={worldClock.setHourFormat} />
          {worldClock.locations.length > 0 && (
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
        {displayMode.mode === "analog" && (
          <div className="flex items-center justify-center gap-2">
            <span className="text-xs text-foreground-muted" aria-hidden="true">
              Accent
            </span>
            <AnalogAccentSelector
              value={analogAccent.accent}
              onChange={analogAccent.setAccent}
              ariaLabel="World Clock analog accent"
            />
          </div>
        )}
      </div>

      <div className="mt-7 w-full">
        {displayMode.mode === "analog" ? (
          <AnalogLocalClock
            timeZone={worldClock.localTimeZone}
            hourFormat={worldClock.hourFormat}
            face={analogFace.face}
            accent={analogAccent.accent}
          />
        ) : (
          <LocalClockHero now={worldClock.now} timeZone={worldClock.localTimeZone} hourFormat={worldClock.hourFormat} />
        )}
      </div>

      {/* Add City keeps its own row below the clock, on the left, above
          the city list; the display settings live above the clock. A
          self-contained native button, not the shared Button primitive:
          Button's base classes (h-11/px-5/rounded-md) and a smaller
          override both target the same CSS properties, and Tailwind orders
          utilities by scale value, so a smaller override would lose the
          cascade (verified against the compiled CSS). */}
      <div className="mt-8 flex w-full">
        <button
          type="button"
          id={ADD_CITY_TRIGGER_ID}
          onClick={() => setSearchOpen(true)}
          className="inline-flex h-10 items-center gap-1.5 rounded-full bg-accent-solid px-4 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add City
        </button>
      </div>

      <div className="mt-6 w-full">
        <LocationList
          locations={worldClock.locations}
          now={worldClock.now}
          hourFormat={worldClock.hourFormat}
          localTimeZone={worldClock.localTimeZone}
          editMode={editMode}
          onRemove={worldClock.removeCity}
          onMoveUp={worldClock.moveCityUp}
          onMoveDown={worldClock.moveCityDown}
          onMoveTo={worldClock.moveCityTo}
        />
      </div>

      {searchOpen && (
        <AddCitySearch
          locations={worldClock.locations}
          now={worldClock.now}
          hourFormat={worldClock.hourFormat}
          onAdd={worldClock.addCity}
          onClose={handleCloseSearch}
        />
      )}

      {/* Discrete structural announcements only (added/removed/reordered/
          format changed) — never a per-second/minute tick. See
          docs/ACCESSIBILITY.md. */}
      <p className="sr-only" role="status" aria-live="polite">
        {worldClock.announcement}
      </p>
    </section>
  );
}
