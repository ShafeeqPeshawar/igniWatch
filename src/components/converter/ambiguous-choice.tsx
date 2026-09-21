import { Clock } from "lucide-react";
import { formatUtcOffsetLabel, formatZoneTime, humanizeTimeZoneLabel, type HourFormat } from "@/lib/timezone/timezone-format";
import type { ResolvedCandidate } from "@/lib/timezone/wall-time";

type AmbiguousChoiceProps = {
  candidates: ResolvedCandidate[];
  timeZone: string;
  hourFormat: HourFormat;
  selectedIndex: number | null;
  onChoose: (index: number) => void;
};

const OCCURRENCE_LABEL = ["Earlier occurrence", "Later occurrence"];

// The domain layer never picks a default (see lib/timezone/wall-time.ts)
// — this is where that choice is deliberately handed to the user. No
// candidate is pre-selected; nothing below the fold shows a target
// conversion until one is chosen. Numeric UTC offsets only, never
// abbreviations (BST/GMT etc.), since ICU doesn't reliably provide them
// everywhere — see docs/ARCHITECTURE.md.
export function AmbiguousChoice({ candidates, timeZone, hourFormat, selectedIndex, onChoose }: AmbiguousChoiceProps) {
  return (
    <div className="w-full rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start gap-2.5">
        <Clock className="mt-0.5 h-4 w-4 shrink-0 text-foreground-muted" aria-hidden="true" />
        <div>
          <p className="text-sm text-foreground">
            This time occurs twice in {humanizeTimeZoneLabel(timeZone)} because the clocks move backward.
          </p>
          <p className="mt-0.5 text-xs text-foreground-muted">Choose which occurrence you mean.</p>
        </div>
      </div>
      <div role="radiogroup" aria-label="Which occurrence do you mean?" className="mt-3 flex flex-col gap-2 sm:flex-row">
        {candidates.map((candidate, index) => {
          const selected = selectedIndex === index;
          return (
            <button
              key={candidate.instant}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChoose(index)}
              className={`flex-1 rounded-lg border px-4 py-3 text-left transition-colors duration-150 ${
                selected ? "border-accent-solid bg-background" : "border-border hover:border-accent/40 hover:bg-background/60"
              }`}
            >
              <span className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-150 ${
                    selected ? "border-accent-solid" : "border-border"
                  }`}
                >
                  {selected && <span className="h-2 w-2 rounded-full bg-accent-solid" />}
                </span>
                <span className="text-xs font-medium uppercase tracking-wide text-foreground-muted">
                  {OCCURRENCE_LABEL[index] ?? `Occurrence ${index + 1}`}
                </span>
              </span>
              <span className="mt-1.5 block pl-6 font-display text-lg tabular-nums text-foreground">
                {formatZoneTime(candidate.instant, timeZone, hourFormat)}
              </span>
              <span className="mt-0.5 block pl-6 text-xs text-foreground-muted">
                {formatUtcOffsetLabel(candidate.offsetMinutes)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
