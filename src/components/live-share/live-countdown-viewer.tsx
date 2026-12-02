"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, Pause, Play, RotateCcw, WifiOff } from "lucide-react";
import { CountdownDisplay } from "@/components/countdown/countdown-display";
import { StopwatchDisplay } from "@/components/stopwatch/stopwatch-display";
import { getViewerElapsedMs, type LiveStopwatchSnapshot } from "@/lib/live-share/live-stopwatch";
import { Button } from "@/components/ui/button";
import { useLiveCountdownViewer } from "@/hooks/use-live-countdown-viewer";
import {
  getViewerFinishAt,
  getViewerRemainingMs,
  type LiveCountdownSnapshot,
} from "@/lib/live-share/live-countdown";
import {
  idleClockSnapshot,
  idleClockSubscribe,
  serverClockSnapshot,
  sharedClockStore,
} from "@/lib/timing/clock-store";

/**
 * The read-only page a share link opens. Deliberately has no controls of
 * any kind — the API it reads from is GET-only for anyone without the
 * owner token.
 */
export function LiveCountdownViewer({ id, label = "Live countdown" }: { id: string; label?: string }) {
  const state = useLiveCountdownViewer(id);

  return (
    <section
      aria-label={label}
      className="mx-auto flex w-full max-w-xl flex-col items-center px-4 pb-12 pt-10 sm:px-6 sm:pt-16"
    >
      {state.kind === "loading" && (
        <p className="mt-24 flex items-center gap-2 text-sm text-foreground-muted" role="status">
          <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          Connecting to live timer…
        </p>
      )}

      {state.kind === "stopped" && (
        <Unavailable
          title="Sharing has ended"
          body="The person who shared this timer stopped sharing it. You can close this page."
          showTimerLink={false}
        />
      )}

      {state.kind === "not-found" && (
        <Unavailable
          title="This timer link is no longer available"
          body="The link may be incorrect, or the timer it shared has expired."
        />
      )}

      {state.kind === "error" && (
        <Unavailable
          title="Can't reach igniWatch"
          body="Check your connection — this page will keep trying while it's open."
        />
      )}

      {state.kind === "ready" &&
        (state.snapshot.timerType === "stopwatch" ? (
          <LiveStopwatchReady snapshot={state.snapshot} clockOffsetMs={state.clockOffsetMs} stale={state.stale} />
        ) : (
          <LiveCountdownReady snapshot={state.snapshot} clockOffsetMs={state.clockOffsetMs} stale={state.stale} />
        ))}
    </section>
  );
}

/**
 * Stopwatch viewer: elapsed time rendered locally from the server-clock
 * anchor (so a refresh, or the owner tab closing, never resets it) and
 * whether it's running or paused. No laps — they stay with the owner.
 */
function LiveStopwatchReady({
  snapshot,
  clockOffsetMs,
  stale,
}: {
  snapshot: LiveStopwatchSnapshot;
  clockOffsetMs: number;
  stale: boolean;
}) {
  const isRunning = snapshot.status === "running";
  const now = useSyncExternalStore(
    isRunning ? sharedClockStore.subscribe : idleClockSubscribe,
    isRunning ? sharedClockStore.getSnapshot : idleClockSnapshot,
    serverClockSnapshot,
  );
  const elapsedMs = getViewerElapsedMs(snapshot, now, clockOffsetMs);
  const announcement = useStatusAnnouncement(snapshot.status, false);

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Live stopwatch</h1>
        <LiveBadge stale={stale} />
      </div>

      <div className="mt-3 flex min-h-8 items-center justify-center">
        {snapshot.status === "running" && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <Play className="h-4 w-4 text-accent" aria-hidden="true" />
            Running
          </p>
        )}
        {snapshot.status === "paused" && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground-muted">
            <Pause className="h-4 w-4" aria-hidden="true" />
            Paused
          </p>
        )}
        {snapshot.status === "idle" && (
          <p className="flex items-center gap-1.5 text-sm font-medium text-foreground-muted">
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Reset — waiting for it to start
          </p>
        )}
      </div>

      <div className="mt-4 w-full">
        <StopwatchDisplay elapsedMs={elapsedMs} mode="digital" />
      </div>

      <p className="mt-10 max-w-sm text-center text-xs text-foreground-muted">
        View only — the stopwatch is controlled from the device that shared it. Changes appear here within a few
        seconds.
      </p>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}

function LiveCountdownReady({
  snapshot,
  clockOffsetMs,
  stale,
}: {
  snapshot: LiveCountdownSnapshot;
  clockOffsetMs: number;
  stale: boolean;
}) {
  const isRunning = snapshot.status === "running";
  const now = useSyncExternalStore(
    isRunning ? sharedClockStore.subscribe : idleClockSubscribe,
    isRunning ? sharedClockStore.getSnapshot : idleClockSnapshot,
    serverClockSnapshot,
  );

  const remainingMs = getViewerRemainingMs(snapshot, now, clockOffsetMs);
  // A running countdown that has hit zero locally is complete even before
  // the next poll confirms it.
  const isCompleted = snapshot.status === "completed" || (isRunning && remainingMs <= 0);
  const finishAt = isCompleted ? null : getViewerFinishAt(snapshot, clockOffsetMs);
  const effectiveStatus = isCompleted ? "completed" : snapshot.status;

  const isLongBreak = snapshot.timerType === "long-break";
  // A deadline reached locally is a natural end, never "early".
  const endedEarly = isCompleted && snapshot.status === "completed" && snapshot.endedEarly;
  const announcement = useStatusAnnouncement(effectiveStatus, isLongBreak);

  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="text-sm font-medium uppercase tracking-wide text-accent">
          {isLongBreak ? "Long break" : "Live countdown"}
        </h1>
        <LiveBadge stale={stale} />
      </div>

      <div className="mt-3 flex min-h-8 flex-col items-center justify-center gap-0.5">
        <StatusLine status={effectiveStatus} finishAt={finishAt} now={now} isLongBreak={isLongBreak} />
        {endedEarly && <p className="text-xs text-foreground-muted">Ended early</p>}
      </div>

      <div className="mt-4 w-full">
        <CountdownDisplay remainingMs={remainingMs} durationMs={snapshot.durationMs} isCompleted={isCompleted} />
      </div>

      <p className="mt-10 max-w-sm text-center text-xs text-foreground-muted">
        View only — the timer is controlled from the device that shared it. Changes appear here within a few
        seconds.
      </p>

      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </>
  );
}

function LiveBadge({ stale }: { stale: boolean }) {
  if (stale) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium text-foreground-muted">
        <WifiOff className="h-3 w-3" aria-hidden="true" />
        Reconnecting
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 px-2 py-0.5 text-[11px] font-medium text-accent">
      <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
      </span>
      Live
    </span>
  );
}

function StatusLine({
  status,
  finishAt,
  now,
  isLongBreak,
}: {
  status: LiveCountdownSnapshot["status"];
  finishAt: number | null;
  now: number;
  isLongBreak: boolean;
}) {
  if (status === "completed") {
    return (
      <p className="flex animate-[completion-in_400ms_ease-out] items-center gap-1.5 text-base font-semibold text-accent">
        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
        {isLongBreak ? "Long break ended" : "Time's up"}
      </p>
    );
  }
  if (status === "paused") {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground-muted">
        <Pause className="h-4 w-4" aria-hidden="true" />
        Paused
      </p>
    );
  }
  if (status === "configuring") {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground-muted">
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        Reset — waiting for it to start
      </p>
    );
  }
  return finishAt !== null ? (
    <p className="text-sm text-foreground-muted">
      Finishes at <span className="font-medium tabular-nums text-foreground">{formatFinishTime(finishAt, now)}</span>
    </p>
  ) : null;
}

function formatFinishTime(finishAt: number, now: number): string {
  const finish = new Date(finishAt);
  const sameDay = finish.toDateString() === new Date(now).toDateString();
  return new Intl.DateTimeFormat(undefined, {
    weekday: sameDay ? undefined : "short",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  }).format(finish);
}

function Unavailable({ title, body, showTimerLink = true }: { title: string; body: string; showTimerLink?: boolean }) {
  return (
    <div className="mt-20 flex flex-col items-center gap-3 text-center">
      <h1 className="text-xl font-semibold text-foreground">{title}</h1>
      <p className="max-w-sm text-sm text-foreground-muted">{body}</p>
      {showTimerLink && (
        <Button as={Link} href="/countdown-timer" variant="secondary" className="mt-3">
          Open the Countdown Timer
        </Button>
      )}
    </div>
  );
}

// Announces discrete status changes only — never the ticking time.
function useStatusAnnouncement(status: string, isLongBreak: boolean) {
  const [announcement, setAnnouncement] = useState("");
  const [previousStatus, setPreviousStatus] = useState(status);
  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (status === "running") setAnnouncement("Running");
    else if (status === "paused") setAnnouncement("Paused");
    else if (status === "completed") setAnnouncement(isLongBreak ? "Long break ended" : "Time's up");
    else setAnnouncement("Timer reset");
  }
  return announcement;
}
