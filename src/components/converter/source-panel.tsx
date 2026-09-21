import { humanizeTimeZoneLabel, type HourFormat } from "@/lib/timezone/timezone-format";
import { MAX_SUPPORTED_YEAR, MIN_SUPPORTED_YEAR } from "@/lib/timezone/wall-time";
import type { ConverterSource } from "@/lib/timezone/converter-source";
import { TimeInput } from "./time-input";

const MIN_DATE = `${MIN_SUPPORTED_YEAR}-01-01`;
const MAX_DATE = `${MAX_SUPPORTED_YEAR}-12-31`;

type SourcePanelProps = {
  source: ConverterSource;
  resolvedSourceZone: string;
  dateIso: string;
  hour: number | null;
  minute: number | null;
  hourFormat: HourFormat;
  onOpenSourcePicker: () => void;
  onChangeDate: (iso: string) => void;
  onChangeHour: (hour: number | null) => void;
  onChangeMinute: (minute: number | null) => void;
  onToday: () => void;
  onTomorrow: () => void;
  onNow: () => void;
  onChangeHourFormat: (format: HourFormat) => void;
};

// A conversion instrument, not a generic form card: identity and its
// "Change" action are one tight cluster (not opposite edges of the row);
// date and time share a single bordered surface, divided rather than
// duplicated as separate boxes, so the whole thing reads as one "source
// moment" rather than a sequence of unrelated fields. See docs/UI-UX.md.
export function SourcePanel({
  source,
  resolvedSourceZone,
  dateIso,
  hour,
  minute,
  hourFormat,
  onOpenSourcePicker,
  onChangeDate,
  onChangeHour,
  onChangeMinute,
  onToday,
  onTomorrow,
  onNow,
  onChangeHourFormat,
}: SourcePanelProps) {
  const sourceLabel = source.kind === "local" ? "Local" : source.city;
  const sourceSubLabel = source.kind === "local" ? humanizeTimeZoneLabel(resolvedSourceZone) : source.country;

  return (
    <div className="w-full">
      <p className="text-xs font-medium uppercase tracking-wide text-accent">From</p>

      <div className="mt-2 inline-flex items-center gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold text-foreground">{sourceLabel}</p>
          <p className="truncate text-sm text-foreground-muted">{sourceSubLabel}</p>
        </div>
        <button
          type="button"
          onClick={onOpenSourcePicker}
          className="shrink-0 rounded-full border border-border px-3 py-1 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
        >
          Change
        </button>
      </div>

      <div className="mt-4 flex flex-col divide-y divide-border rounded-2xl border border-border bg-surface/60 sm:flex-row sm:divide-x sm:divide-y-0">
        <div className="flex flex-col gap-1.5 p-4 sm:w-[38%]">
          <label htmlFor="converter-date" className="text-[11px] font-medium uppercase tracking-wide text-foreground-muted">
            Date
          </label>
          <input
            id="converter-date"
            type="date"
            min={MIN_DATE}
            max={MAX_DATE}
            value={dateIso}
            onChange={(event) => onChangeDate(event.target.value)}
            className="rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground shadow-sm focus:border-accent focus:outline-none focus:ring-4 focus:ring-accent/15"
          />
        </div>

        <div className="flex flex-col gap-1.5 p-4 sm:flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-medium uppercase tracking-wide text-foreground-muted">Time</p>
            <div role="group" aria-label="Hour format" className="inline-flex items-center gap-0.5 rounded-full border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => onChangeHourFormat("12")}
                aria-pressed={hourFormat === "12"}
                className={`rounded-full px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                  hourFormat === "12" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
                }`}
              >
                12h
              </button>
              <button
                type="button"
                onClick={() => onChangeHourFormat("24")}
                aria-pressed={hourFormat === "24"}
                className={`rounded-full px-2 py-1 text-[11px] font-medium transition-colors duration-150 ${
                  hourFormat === "24" ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
                }`}
              >
                24h
              </button>
            </div>
          </div>
          <TimeInput hour={hour} minute={minute} hourFormat={hourFormat} onChangeHour={onChangeHour} onChangeMinute={onChangeMinute} />
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={onToday}
          className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
        >
          Today
        </button>
        <button
          type="button"
          onClick={onTomorrow}
          className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
        >
          Tomorrow
        </button>
        <span className="mx-0.5 h-4 w-px bg-border" aria-hidden="true" />
        <button
          type="button"
          onClick={onNow}
          className="rounded-full border border-border px-3.5 py-1.5 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
        >
          Now
        </button>
      </div>
    </div>
  );
}
