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

const ADD_CITY_TRIGGER_ID = "add-city-trigger";

// Visual hierarchy, top to bottom: World Clock identity -> Local hero ->
// Add City / format controls -> saved locations -> SEO content (rendered
// by the route, not here) — see docs/UI-UX.md.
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
      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">World Clock</h1>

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

      {/* Phase 6E3.3: three semantic control groups — city management, display
          settings, analog customization — each its own explicit row on
          mobile (a plain 2-column grid with every control pinned to an
          exact cell via col-start/row-start, immune to the conditional
          Edit/Face controls collapsing rows via ordinary grid auto-flow)
          and reflowed at sm:+ into the single row the desktop toolbar has
          already been human-reviewed and approved in: Add City sits alone
          on the far left, then one big gap (sm:ml-auto on the first
          display control, which — being the sole auto-margined item —
          pulls everything after it, the whole display/analog/Edit
          cluster, to the far right edge as one packed group with a small
          uniform gap between its own members), mirroring the original
          layout's single big AddCity<->cluster gap. Every control below
          is a single instance — nothing is duplicated for mobile vs.
          desktop, only repositioned via CSS (see docs/ARCHITECTURE.md,
          Phase 6E3.3). */}
      <div className="mt-8 grid w-full grid-cols-2 items-center gap-3 sm:flex sm:flex-wrap sm:gap-2">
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
          className="col-start-1 row-start-1 inline-flex h-10 items-center justify-self-start gap-1.5 rounded-full bg-accent-solid px-4 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95 sm:order-1"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add City
        </button>

        {/* Row 2 (mobile) / packed cluster start (desktop) — display
            format controls: Digital/Analog and 12h/24h. */}
        <div className="col-start-1 row-start-2 justify-self-start sm:order-2 sm:ml-auto">
          <LocalHeroModeToggle mode={displayMode.mode} onChange={displayMode.setMode} />
        </div>
        <div className="col-start-2 row-start-2 justify-self-end sm:order-4">
          <HourFormatToggle value={worldClock.hourFormat} onChange={worldClock.setHourFormat} />
        </div>

        {/* Row 3 (mobile, analog only) / packed cluster middle (desktop) —
            analog customization. The "Face" label is a plain, quiet,
            mobile-only affordance (`sm:hidden`) rather than a heading or
            bordered panel; it's `aria-hidden` since AnalogFaceSelector's
            own `role="group" aria-label` already fully describes the
            control on its own — a visible+ARIA label here would announce
            it twice. Accent (Phase 6E5.4) deliberately does NOT join this
            same cluster — four swatches need materially more horizontal
            room than three face labels, so it lives on its own separate
            row below this whole control group instead (see below) rather
            than crowding this one. */}
        {displayMode.mode === "analog" && (
          <>
            <span className="col-start-1 row-start-3 justify-self-start text-xs text-foreground-muted sm:hidden" aria-hidden="true">
              Face
            </span>
            <div className="col-start-2 row-start-3 justify-self-end sm:order-3">
              <AnalogFaceSelector face={analogFace.face} onChange={analogFace.setFace} ariaLabel="World Clock analog face" />
            </div>
          </>
        )}

        {worldClock.locations.length > 0 && (
          <button
            type="button"
            onClick={() => setEditMode((value) => !value)}
            aria-pressed={editMode}
            className={`col-start-2 row-start-1 justify-self-end rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors duration-150 sm:order-5 sm:ml-1 ${
              editMode
                ? "border-accent-solid bg-accent-solid text-white"
                : "border-border text-foreground-muted hover:border-accent/40 hover:text-foreground"
            }`}
          >
            {editMode ? "Done" : "Edit"}
          </button>
        )}
      </div>

      {/* A genuinely separate row (Phase 6E5.4), not part of the Row
          1-3/packed-cluster structure above — the same shape at both
          mobile and desktop, since swatches need more horizontal room
          than a text-label selector and read best as their own quiet
          line under the rest of the toolbar rather than squeezed into
          it. Visible "Accent" label kept at every width (unlike Face's
          mobile-only label): unlike Face, this row has no neighbouring
          control to supply that context at desktop either. */}
      {displayMode.mode === "analog" && (
        <div className="mt-3 flex items-center justify-center gap-2">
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
