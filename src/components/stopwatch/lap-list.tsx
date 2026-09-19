import { formatStopwatchTime } from "@/lib/timing/format";
import type { StopwatchLap } from "@/lib/timing/stopwatch";

// Newest lap first — while a stopwatch is running, the lap someone just
// recorded is what they want to see next, not the first one from minutes
// ago. Capped height with internal scrolling keeps a long history from
// pushing the controls (or the page) around, and stays visually secondary
// to the stopwatch itself: small type, muted lap numbers, no heavy
// data-table chrome.
export function LapList({ laps }: { laps: StopwatchLap[] }) {
  if (laps.length === 0) return null;

  return (
    <div className="mt-10 w-full max-w-sm">
      <h2 className="text-xs font-medium uppercase tracking-wide text-foreground-muted">
        Laps
      </h2>
      <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <thead className="sticky top-0 border-b border-border bg-surface text-[11px] uppercase tracking-wider text-foreground-muted">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">
                Lap
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                Split
              </th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">
                Total
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/70">
            {laps.map((lap) => (
              <tr key={lap.lapNumber}>
                <td className="px-4 py-3 text-foreground-muted tabular-nums">{lap.lapNumber}</td>
                <td className="px-4 py-3 text-right font-display tabular-nums text-foreground">
                  {formatStopwatchTime(lap.lapMs)}
                </td>
                <td className="px-4 py-3 text-right font-display tabular-nums text-foreground-muted">
                  {formatStopwatchTime(lap.cumulativeMs)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
