"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import { CITY_DIRECTORY_SIZE, searchCities, type CityEntry } from "@/lib/timezone/city-directory";
import { formatZoneTime, type HourFormat } from "@/lib/timezone/timezone-format";
import { getFocusWrapTarget } from "@/hooks/use-focus-view";

type LocationSearchDialogProps = {
  heading: string;
  hourFormat: HourFormat;
  /** Shown as a selectable first row above search results — the Converter's source picker only. */
  includeLocalOption?: boolean;
  onSelectLocal?: () => void;
  /** A result the caller wants shown as unavailable (already a target, or already the current source). */
  isDisabled: (entry: CityEntry) => boolean;
  disabledLabel: string;
  limitReached?: boolean;
  limitMessage?: string;
  onSelect: (entry: CityEntry) => void;
  /** Target-add keeps the dialog open for adding several cities in one visit; source-change closes immediately since only one selection is meaningful. */
  closeOnSelect: boolean;
  onClose: () => void;
};

/**
 * The same accessible combobox pattern World Clock's Add City dialog
 * established, generalized so the Converter's two pickers (source,
 * target) share one implementation instead of two near-identical copies.
 * World Clock's own `AddCitySearch` is left untouched — extracting it
 * into this shape too would have meant risking its already-reviewed,
 * approved behavior for a Phase 5C3 UI, which wasn't worth it; this
 * component is written cleanly enough to be adopted there later if a
 * third consumer ever needs it, matching how `SoundMenu` was relocated
 * only once Pomodoro genuinely needed it (see docs/ARCHITECTURE.md).
 */
export function LocationSearchDialog({
  heading,
  hourFormat,
  includeLocalOption = false,
  onSelectLocal,
  isDisabled,
  disabledLabel,
  limitReached = false,
  limitMessage,
  onSelect,
  closeOnSelect,
  onClose,
}: LocationSearchDialogProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const [previewNow] = useState(() => Date.now());

  const results = useMemo(() => searchCities(query), [query]);
  const roundedDirectorySize = Math.floor(CITY_DIRECTORY_SIZE / 50) * 50;

  const [previousQuery, setPreviousQuery] = useState(query);
  if (query !== previousQuery) {
    setPreviousQuery(query);
    setActiveIndex(0);
  }

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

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

  function handleSelect(entry: CityEntry) {
    if (isDisabled(entry) || limitReached) return;
    onSelect(entry);
    if (closeOnSelect) {
      onClose();
    } else {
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

  const activeId = results[activeIndex] ? `location-search-option-${results[activeIndex].id}` : undefined;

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
        aria-labelledby="location-search-heading"
        className="flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-lg"
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <h2 id="location-search-heading" className="text-base font-semibold text-foreground">
            {heading}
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
          <label htmlFor="location-search-input" className="sr-only">
            Search for a city
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-foreground-muted"
              aria-hidden="true"
            />
            <input
              id="location-search-input"
              ref={inputRef}
              type="text"
              role="combobox"
              aria-expanded="true"
              aria-controls="location-search-listbox"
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
          {limitReached && limitMessage && <p className="mt-2.5 text-xs text-foreground-muted">{limitMessage}</p>}
        </div>

        <div className="flex-1 overflow-y-auto border-t border-border px-2 py-2">
          {includeLocalOption && query.trim().length === 0 && (
            <button
              type="button"
              onClick={() => {
                onSelectLocal?.();
                onClose();
              }}
              className="mb-1 flex w-full items-center rounded-lg px-3.5 py-3 text-left text-sm font-medium text-foreground transition-colors duration-100 hover:bg-background"
            >
              Local — browser time zone
            </button>
          )}

          {query.trim().length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-foreground-muted">
              Search {roundedDirectorySize}+ cities worldwide.
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-8 text-center text-sm text-foreground-muted">
              No cities found for &ldquo;{query}&rdquo;.
            </p>
          ) : (
            <ul id="location-search-listbox" role="listbox" aria-label="City search results">
              {results.map((entry, index) => {
                const disabled = isDisabled(entry) || limitReached;
                const active = index === activeIndex;
                return (
                  <li key={entry.id} id={`location-search-option-${entry.id}`} role="option" aria-selected={active}>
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
                        {isDisabled(entry) ? disabledLabel : formatZoneTime(previewNow, entry.timeZone, hourFormat)}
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
