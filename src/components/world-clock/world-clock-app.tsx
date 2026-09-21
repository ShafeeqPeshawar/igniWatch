"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { useWorldClock } from "@/hooks/use-world-clock";
import { useWorldClockDisplayMode } from "@/hooks/use-world-clock-display-mode";
import { LocalClockHero } from "./local-clock-hero";
import { AnalogLocalClock } from "./analog-local-clock";
import { LocalHeroModeToggle } from "./local-hero-mode-toggle";
import { LocationList } from "./location-list";
import { HourFormatToggle } from "./hour-format-toggle";
import { AddCitySearch } from "./add-city-search";

const ADD_CITY_TRIGGER_ID = "add-city-trigger";

// Visual hierarchy, top to bottom: World Clock identity -> Local hero ->
// Add City / format controls -> saved locations -> SEO content (rendered
// by the route, not here) — see docs/UI-UX.md.
export function WorldClockApp() {
  const worldClock = useWorldClock();
  const displayMode = useWorldClockDisplayMode();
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
      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">World Clock</h1>

      <div className="mt-7 w-full">
        {displayMode.mode === "analog" ? (
          <AnalogLocalClock timeZone={worldClock.localTimeZone} hourFormat={worldClock.hourFormat} />
        ) : (
          <LocalClockHero now={worldClock.now} timeZone={worldClock.localTimeZone} hourFormat={worldClock.hourFormat} />
        )}
      </div>

      <div className="mt-8 flex w-full flex-wrap items-center justify-between gap-3">
        {/* A self-contained native button, not the shared Button primitive:
            Button's base classes (h-11/px-5/rounded-md) and a smaller
            override both target the same CSS properties, and Tailwind's
            generated stylesheet orders utilities by scale value, not by
            where they appear in the className string — so a *smaller*
            override loses the cascade to the base class (verified against
            the actual compiled CSS). Scaling up, as PomodoroControls does,
            happens to always win for the same reason, which is why that
            pattern looks safe but doesn't generalize to scaling down. */}
        <button
          type="button"
          id={ADD_CITY_TRIGGER_ID}
          onClick={() => setSearchOpen(true)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full bg-accent-solid px-4 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add City
        </button>

        {/* The two display controls (mode, hour format) share a tighter
            gap-2, grouped in their own flex row; Edit sits in the outer
            row's slightly larger gap-3 — a subtle structural separation
            (human review, 6D4: Edit read as a third display-setting
            group) without a divider line, heading, or settings panel. */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <LocalHeroModeToggle mode={displayMode.mode} onChange={displayMode.setMode} />
            <HourFormatToggle value={worldClock.hourFormat} onChange={worldClock.setHourFormat} />
          </div>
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
