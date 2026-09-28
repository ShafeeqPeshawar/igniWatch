"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AlarmClock, Bell, BellRing } from "lucide-react";
import type { useAlarmRuntime } from "@/hooks/use-alarm-runtime";
import {
  formatRingingOccurrenceTime,
  resolveActiveSurfaceAnnouncement,
  resolveActiveSurfaceHeading,
  resolveBulkActionLabel,
  resolveRingingDocumentTitle,
  ringingDismissButtonId,
  RINGING_DOCUMENT_TITLE_ALARM,
  RINGING_DOCUMENT_TITLE_MIXED,
  RINGING_DOCUMENT_TITLE_REMINDER,
  splitRingingTime,
} from "@/lib/scheduling/ringing-presentation";
import { resolveOccurrenceActionLabel } from "@/lib/scheduling/presentation";

const RINGING_TITLES = new Set([RINGING_DOCUMENT_TITLE_ALARM, RINGING_DOCUMENT_TITLE_REMINDER, RINGING_DOCUMENT_TITLE_MIXED]);

type AlarmRuntime = ReturnType<typeof useAlarmRuntime>;

type AlarmRingingSurfaceProps = {
  runtime: AlarmRuntime;
};

/**
 * Phase 7C2.3 — the visible, accessible ringing experience. Presentation
 * only: every Dismiss action calls straight through to the runtime's own
 * `dismissOccurrence`/`dismissAll` (never `acknowledgeOccurrence`, never
 * touches coordinator state directly, never computes due occurrences
 * itself). Every field shown — time, label — comes from each
 * `ActiveOccurrence`'s activation-time snapshot, per the Phase 7C2.2 audit's
 * binding rule; `currentAudioOwnerKey` is deliberately unused here — audio
 * doesn't exist yet (Phase 7C2.4), and every active occurrence is presented
 * as equally active regardless of which one (if any) would eventually own
 * sound.
 *
 * **Non-modal, deliberately.** A ringing alarm needs attention, but the
 * rest of igniWatch must stay usable — no backdrop, no `role="dialog"`,
 * no focus trap. The surface is a fixed, elevated panel (`z-50`, no
 * backdrop) that the user can simply ignore and keep using the page
 * around; Escape does nothing here (Dismiss is a real action, never
 * accidental), and existing per-page shortcuts (Stopwatch Space/L/R, Focus
 * Workspace Escape) are completely untouched since this component adds no
 * global key listener of any kind.
 *
 * **Focus management**, one effect, driven by comparing the previous and
 * current `activeDue` occurrence keys:
 * - 0 → N (first activation): remembers `document.activeElement`, moves
 *   focus to the surface's own heading (`tabIndex={-1}`, not a Dismiss
 *   button — deterministic regardless of whether 1 or several alarms
 *   activated in the same tick).
 * - N → N+1 (another alarm joins): no focus change at all.
 * - N → 1..N-1 (one of several dismissed): focus moves to a sibling
 *   Dismiss button, chosen by the row's own click handler *before* the
 *   dismissal (the next remaining occurrence, or the previous one if the
 *   last row was dismissed), looked up by id after the removal commits.
 * - N → 0 (final dismissal, including Dismiss All): restores focus to the
 *   element remembered at activation, only if it's still connected to the
 *   document — a route navigation that unmounted it is never chased.
 *
 * **`document.title`**: owns the tab title while `activeDue.length > 0`,
 * restoring the exact previous title once it returns to empty. Also
 * re-asserts the ringing title on route navigation (`usePathname` in the
 * effect's dependency array) — Next.js's own metadata-driven title update
 * can otherwise overwrite the ringing title underneath this component when
 * the user navigates while an alarm is still active; the captured
 * "previous title" is refreshed to the newly-navigated route's own title
 * in that case too, so dismissing after navigating away restores the
 * *current* route's title, not a stale one from wherever ringing began.
 *
 * **Phase 7E.4 — kind-aware, still one surface, never a second overlay.**
 * Every hardcoded "Alarm ringing"/"Dismiss"/"Dismiss All" literal below is
 * now resolved from `ringing-presentation.ts`'s kind-aware helpers
 * (`resolveActiveSurfaceHeading`/`resolveActiveSurfaceAnnouncement`/
 * `resolveRingingDocumentTitle`/`resolveBulkActionLabel`) and
 * `presentation.ts`'s frozen `resolveOccurrenceActionLabel`, reading
 * `ActiveOccurrence.kind` — already snapshotted since Phase 7C2.2, never
 * newly added here. An all-Alarm active set's wording, colors, icon, and
 * layout are byte-for-byte identical to before this phase; a Reminder
 * gets a calmer icon/color treatment (never the warm "urgency" accent
 * Alarm uses) and its own message-first hero layout (the message is the
 * semantic hero, the time secondary — the exact inversion `ReminderRow`
 * already established for the management list). `dismissOccurrence`/
 * `dismissAll` themselves are completely unchanged — both kinds' actions
 * route through the identical, unmodified acknowledgement path.
 */
export function AlarmRingingSurface({ runtime }: AlarmRingingSurfaceProps) {
  const { activeDue, dismissOccurrence, dismissAll, hourFormat, localTimeZone } = runtime;
  const pathname = usePathname();

  const headingRef = useRef<HTMLHeadingElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const previousKeysRef = useRef<string[]>([]);
  const pendingFocusKeyRef = useRef<string | null>(null);
  const previousTitleRef = useRef<string | null>(null);

  const [announcement, setAnnouncement] = useState("");

  // Focus management + activation announcement — see the component doc
  // comment above for the exact rules. One effect, one previous/current
  // comparison, so the two concerns can never disagree about what "just
  // happened" was.
  useEffect(() => {
    const previousKeys = previousKeysRef.current;
    const currentKeys = activeDue.map((occurrence) => occurrence.occurrenceKey);
    previousKeysRef.current = currentKeys;

    if (previousKeys.length === 0 && currentKeys.length > 0) {
      previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      headingRef.current?.focus();
      setAnnouncement(resolveActiveSurfaceAnnouncement(activeDue, localTimeZone, hourFormat));
    } else if (currentKeys.length > previousKeys.length) {
      setAnnouncement(resolveActiveSurfaceAnnouncement(activeDue, localTimeZone, hourFormat));
    } else if (previousKeys.length > 0 && currentKeys.length === 0) {
      const target = previousFocusRef.current;
      if (target?.isConnected) target.focus();
      previousFocusRef.current = null;
    } else if (currentKeys.length < previousKeys.length && pendingFocusKeyRef.current) {
      const key = pendingFocusKeyRef.current;
      const target = document.getElementById(ringingDismissButtonId(key));
      (target ?? headingRef.current)?.focus();
    }
    pendingFocusKeyRef.current = null;
  }, [activeDue, localTimeZone, hourFormat]);

  // document.title ownership — see the component doc comment for the
  // route-navigation reasoning. Phase 7E.4: the title is now kind-aware
  // (resolveRingingDocumentTitle), so it can legitimately take on more
  // than one value while active (e.g. Alarm-only -> mixed as composition
  // changes) — `RINGING_TITLES` generalizes the original single-constant
  // comparison to "is document.title currently one of OUR OWN titles,"
  // preserving the exact original refresh-on-navigation behavior: a
  // route change lets Next.js's own metadata overwrite document.title
  // before this effect re-runs, so it's never mistaken for our own title
  // and is correctly re-captured as the new route's "previous" title.
  const ringingTitle = activeDue.length > 0 ? resolveRingingDocumentTitle(activeDue) : null;
  useEffect(() => {
    if (ringingTitle !== null) {
      if (!RINGING_TITLES.has(document.title)) {
        previousTitleRef.current = document.title;
      }
      document.title = ringingTitle;
    } else if (previousTitleRef.current !== null) {
      document.title = previousTitleRef.current;
      previousTitleRef.current = null;
    }
  }, [ringingTitle, pathname]);

  // Defensive cleanup — this component is root-mounted and never normally
  // unmounts, but if it ever does while still overriding the title, don't
  // leave a stale "Alarm ringing" title behind.
  useEffect(() => {
    return () => {
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
      }
    };
  }, []);

  function handleDismiss(occurrenceKey: string) {
    const keys = activeDue.map((occurrence) => occurrence.occurrenceKey);
    const index = keys.indexOf(occurrenceKey);
    pendingFocusKeyRef.current = keys[index + 1] ?? keys[index - 1] ?? null;
    dismissOccurrence(occurrenceKey);
  }

  // Phase 7E.4 — icon/color are the one piece of kind-aware presentation
  // that isn't plain text (`ringing-presentation.ts` only ever resolves
  // strings), so they're decided here rather than in that module. An
  // all-Alarm active set keeps its exact existing AlarmClock icon and
  // warm accent color, unchanged. An all-Reminder set gets a calmer,
  // muted treatment with a distinct icon — deliberately never the same
  // warm "urgency" accent Alarm uses. A mixed set gets a third, neutral
  // icon, also muted, since neither Alarm's nor Reminder's own icon would
  // truthfully represent the other kind present alongside it.
  const allAlarms = activeDue.length > 0 && activeDue.every((occurrence) => occurrence.kind === "alarm");
  const allReminders = activeDue.length > 0 && activeDue.every((occurrence) => occurrence.kind === "reminder");
  const HeaderIcon = allAlarms ? AlarmClock : allReminders ? BellRing : Bell;
  const headerColorClass = allAlarms ? "text-accent" : "text-foreground-muted";

  return (
    <>
      {/* Kept mounted at all times (even with empty text) — some screen
          readers miss the first announcement if a live region and its
          content both appear in the same DOM update. */}
      <p role="alert" className="sr-only">
        {announcement}
      </p>

      {activeDue.length > 0 && (
        <div
          role="region"
          aria-label={resolveActiveSurfaceHeading(activeDue)}
          className="fixed left-1/2 top-20 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-border bg-surface p-5 shadow-md"
        >
          <div className={`flex items-center justify-center gap-1.5 text-xs font-medium uppercase tracking-wide ${headerColorClass}`}>
            <HeaderIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <h2 ref={headingRef} tabIndex={-1} className="outline-none">
              {resolveActiveSurfaceHeading(activeDue)}
            </h2>
          </div>

          {activeDue.length === 1 ? (
            (() => {
              const occurrence = activeDue[0];
              const isReminder = occurrence.kind === "reminder";
              const actionLabel = resolveOccurrenceActionLabel(occurrence.kind);
              const { time, period } = splitRingingTime(formatRingingOccurrenceTime(occurrence, localTimeZone, hourFormat));
              return (
                <div className="mt-2 flex flex-col items-center text-center">
                  {/* Reminder: message-first hero (the message is the
                      semantic hero, per Phase 7E.1/7E.4 — mirrors
                      ReminderRow's own inverted hierarchy). Alarm: time-
                      first hero, pixel-identical to before this phase. */}
                  {isReminder ? (
                    <>
                      <p className="line-clamp-3 max-w-full font-display text-2xl font-medium tracking-tight text-foreground">
                        {occurrence.label}
                      </p>
                      <p className="mt-1.5 whitespace-nowrap text-sm tabular-nums text-foreground-muted">
                        {time}
                        {period && <span className="ml-1">{period}</span>}
                      </p>
                    </>
                  ) : (
                    <>
                      <p className="whitespace-nowrap font-display text-5xl tabular-nums tracking-tight text-foreground">
                        {time}
                        {period && <span className="ml-1.5 align-top text-lg font-medium tracking-normal text-foreground-muted">{period}</span>}
                      </p>
                      {occurrence.label && (
                        <p className="mt-1 line-clamp-2 max-w-full text-sm font-medium text-foreground">{occurrence.label}</p>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    id={ringingDismissButtonId(occurrence.occurrenceKey)}
                    onClick={() => handleDismiss(occurrence.occurrenceKey)}
                    className="mt-3.5 inline-flex h-11 items-center justify-center rounded-full bg-accent-solid px-7 text-sm font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
                  >
                    {actionLabel}
                  </button>
                </div>
              );
            })()
          ) : (
            <div className="mt-2.5">
              <ul className="max-h-[50vh] divide-y divide-border overflow-y-auto">
                {activeDue.map((occurrence) => {
                  const fullTime = formatRingingOccurrenceTime(occurrence, localTimeZone, hourFormat);
                  const { time, period } = splitRingingTime(fullTime);
                  const actionLabel = resolveOccurrenceActionLabel(occurrence.kind);
                  return (
                    <li key={occurrence.occurrenceKey} className="flex items-center justify-between gap-3 py-3.5">
                      <div className="min-w-0">
                        <p className="whitespace-nowrap font-display text-2xl tabular-nums tracking-tight text-foreground">
                          {time}
                          {period && <span className="ml-1 align-top text-xs font-medium tracking-normal text-foreground-muted">{period}</span>}
                        </p>
                        {occurrence.label && <p className="mt-0.5 truncate text-xs font-medium text-foreground-muted">{occurrence.label}</p>}
                      </div>
                      <button
                        type="button"
                        id={ringingDismissButtonId(occurrence.occurrenceKey)}
                        onClick={() => handleDismiss(occurrence.occurrenceKey)}
                        aria-label={`${actionLabel} ${fullTime}${occurrence.label ? `, ${occurrence.label}` : ""}`}
                        className="shrink-0 rounded-full bg-accent-solid px-3.5 py-1.5 text-xs font-medium text-white transition duration-150 hover:bg-accent-solid-hover active:scale-95"
                      >
                        {actionLabel}
                      </button>
                    </li>
                  );
                })}
              </ul>
              <button
                type="button"
                onClick={dismissAll}
                className="mt-4 w-full rounded-full border border-border px-4 py-2 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
              >
                {resolveBulkActionLabel(activeDue)}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
