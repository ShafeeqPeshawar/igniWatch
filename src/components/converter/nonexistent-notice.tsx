import { Clock } from "lucide-react";
import { humanizeTimeZoneLabel, type HourFormat } from "@/lib/timezone/timezone-format";
import type { WallTimeResolution } from "@/lib/timezone/wall-time";

type NonexistentNoticeProps = {
  resolution: Extract<WallTimeResolution, { status: "nonexistent" }>;
  timeZone: string;
  hourFormat: HourFormat;
  onUseNextValidTime: () => void;
};

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats a plain wall-clock reading (not tied to any specific instant) per the hour-format preference — distinct from formatZoneTime, which needs a real instant+zone. */
function formatClockReading(hour: number, minute: number, hourFormat: HourFormat): string {
  if (hourFormat === "24") return `${pad2(hour)}:${pad2(minute)}`;
  const period = hour < 12 ? "AM" : "PM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12}:${pad2(minute)} ${period}`;
}

// Generated entirely from the engine's actual transition data — never a
// hardcoded "+1 hour" assumption, since real transitions include 30/45
// minute shifts and (Pacific/Apia) a full 24-hour date-line jump. See
// lib/timezone/wall-time.ts. Visually paired with AmbiguousChoice (same
// restrained icon + split primary/secondary message), not styled as an
// application error — no red, no alarm iconography.
export function NonexistentNotice({ resolution, timeZone, hourFormat, onUseNextValidTime }: NonexistentNoticeProps) {
  const fromLabel = formatClockReading(resolution.skippedFrom.hour, resolution.skippedFrom.minute, hourFormat);
  const toLabel = formatClockReading(resolution.skippedTo.hour, resolution.skippedTo.minute, hourFormat);

  return (
    <div className="w-full rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start gap-2.5">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-foreground-muted" aria-hidden="true" />
        <div>
          <p className="text-sm text-foreground">This local time doesn&apos;t exist in {humanizeTimeZoneLabel(timeZone)}.</p>
          <p className="mt-0.5 text-xs text-foreground-muted">
            Clocks move forward from {fromLabel} to {toLabel}.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={onUseNextValidTime}
        className="mt-3 ml-[26px] rounded-full bg-accent-solid px-4 py-2 text-xs font-medium text-white transition-colors duration-150 hover:bg-accent-solid-hover"
      >
        Use next valid time
      </button>
    </div>
  );
}
