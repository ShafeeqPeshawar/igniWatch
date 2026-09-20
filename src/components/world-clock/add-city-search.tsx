"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { CITY_DIRECTORY_SIZE, searchCities, type CityEntry } from "@/lib/timezone/city-directory";
import { isDuplicateLocation, MAX_SAVED_LOCATIONS, type AddLocationResult, type SavedLocation } from "@/lib/timezone/saved-location";
import { formatZoneTime, type HourFormat } from "@/lib/timezone/timezone-format";
import { getFocusWrapTarget } from "@/hooks/use-focus-view";

type AddCitySearchProps = {
  locations: SavedLocation[];
  now: number;
  hourFormat: HourFormat;
  onAdd: (entry: CityEntry) => AddLocationResult;
  onClose: () => void;
};

// An accessible combobox pattern inside a modal dialog — not a tiny
// dropdown, and not a command-palette dependency. Search itself is the
// already-tested `searchCities`; this component only renders results and
// manages interaction (see docs/ARCHITECTURE.md — never duplicate the
// ranking/matching logic here). Responsive via plain Tailwind breakpoints:
// centered on desktop, a large near-full-height sheet at mobile widths,
// rather than two separate implementations.
export function AddCitySearch({ locations, now, hourFormat, onAdd, onClose }: AddCitySearchProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => searchCities(query), [query]);
  const atLimit = locations.length >= MAX_SAVED_LOCATIONS;

  // Resets the active result to the top whenever the query text changes —
  // adjusted during render (the pattern used throughout this codebase for
  // state derived from a changing input), not a useEffect calling
  // setState, per React's purity rules.
  const [previousQuery, setPreviousQuery] = useState(query);
  if (query !== previousQuery) {
    setPreviousQuery(query);
    setActiveIndex(0);
  }

  // Focus the input on open; restore is the caller's job (it knows which
  // trigger launched this), matching the division of responsibility
  // useFocusView already uses for its own focus capture/restore.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // A small, self-contained Tab-trap — reuses the same tested wrap
  // decision useFocusView's fallback overlay uses, rather than
  // reintroducing an independent implementation of the same logic.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const container = dialogRef.current;
      if (!container) return;
      const focusable = Array.from(
        container.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled])'),
      );
      if (focusable.length === 0) return;
      const target = getFocusWrapTarget<HTMLElement>(
        document.activeElement as HTMLElement | null,
        focusable[0],
        focusable[focusable.length - 1],
        event.shiftKey,
      );
      if (target) {
        event.preventDefault();
        target.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  function isSelectable(entry: CityEntry): boolean {
    return !isDuplicateLocation(locations, entry) && !atLimit;
  }

  function handleSelect(entry: CityEntry) {
    if (!isSelectable(entry)) return;
    const result = onAdd(entry);
    if (result.ok) {
      setQuery("");
      setActiveIndex(0);
      inputRef.current?.focus();
    }
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, Math.max(results.length - 1, 0)));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const entry = results[activeIndex];
      if (entry) handleSelect(entry);
    }
  }

  const activeId = results[activeIndex] ? `add-city-option-${results[activeIndex].id}` : undefined;
  const roundedDirectorySize = Math.floor(CITY_DIRECTORY_SIZE / 50) * 50;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/35 p-4 pt-16 sm:items-center sm:pt-4"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-city-heading"
        className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="add-city-heading" className="text-base font-semibold text-foreground">
            Add City
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="px-5 py-4">
          <label htmlFor="add-city-input" className="sr-only">
            Search for a city
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted"
              aria-hidden="true"
            />
            <input
              id="add-city-input"
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="add-city-listbox"
              aria-activedescendant={activeId}
              aria-autocomplete="list"
              autoComplete="off"
              placeholder="Search for a city…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={handleInputKeyDown}
              className="w-full rounded-lg border border-border bg-background py-2.5 pl-9 pr-3 text-sm text-foreground placeholder:text-foreground-muted focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
            />
          </div>
          {atLimit && (
            <p className="mt-2.5 text-xs text-foreground-muted">
              You&apos;ve saved the maximum of {MAX_SAVED_LOCATIONS} locations. Remove one to add another.
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto border-t border-border px-2 py-2">
          {query.trim().length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-foreground-muted">
              Search {roundedDirectorySize}+ cities worldwide.
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-foreground-muted">
              No cities found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul id="add-city-listbox" role="listbox" aria-label="City search results">
              {results.map((entry, index) => {
                const duplicate = isDuplicateLocation(locations, entry);
                const disabled = duplicate || atLimit;
                const active = index === activeIndex;
                return (
                  <li key={entry.id} id={`add-city-option-${entry.id}`} role="option" aria-selected={active}>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleSelect(entry)}
                      onMouseEnter={() => setActiveIndex(index)}
                      className={`flex w-full items-center justify-between gap-3 rounded-lg px-3.5 py-3 text-left text-sm transition-colors duration-100 disabled:cursor-default ${
                        active && !disabled ? "bg-background" : ""
                      } ${disabled ? "opacity-50" : ""}`}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-medium text-foreground">{entry.city}</span>
                        <span className="block truncate text-xs text-foreground-muted">{entry.country}</span>
                      </span>
                      <span className="shrink-0 whitespace-nowrap text-xs text-foreground-muted">
                        {duplicate ? "Already added" : formatZoneTime(now, entry.timeZone, hourFormat)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
