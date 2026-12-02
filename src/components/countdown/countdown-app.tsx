"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Maximize2, Minimize2 } from "lucide-react";
import { useCountdown } from "@/hooks/use-countdown";
import { useCountdownShortcuts } from "@/hooks/use-countdown-shortcuts";
import { focusViewBackgroundClass, useFocusView } from "@/hooks/use-focus-view";
import { useCompletionSound } from "@/hooks/use-completion-sound";
import { formatDurationForAnnouncement } from "@/lib/timing/format";
import { CountdownDisplay } from "./countdown-display";
import { CountdownControls } from "./countdown-controls";
import { DurationPresets } from "./duration-presets";
import { DurationEditor } from "./duration-editor";
import { SoundMenu } from "@/components/audio/sound-menu";
import { useLiveCountdownShare } from "@/hooks/use-live-countdown-share";
import { LiveSharePanel } from "./live-share-panel";
import { TimerColourSelector } from "@/components/theme/timer-colour-selector";
import { useTimerAccent } from "@/hooks/use-timer-accent";
import { useTimerControlLock } from "@/hooks/use-timer-control-lock";
import { ControlLockButton, LockableControls } from "@/components/timer-controls/control-lock";

const DEFAULT_DURATION_MS = 5 * 60_000;

export function CountdownApp() {
  const countdown = useCountdown(DEFAULT_DURATION_MS);
  const sound = useCompletionSound();
  const containerRef = useRef<HTMLDivElement>(null);
  const focusView = useFocusView(containerRef);
  const timerAccent = useTimerAccent();

  // "Lock controls": tab-local, released when the countdown stops running
  // (including when it completes, so Stop sound / Restart work as usual).
  const controlLock = useTimerControlLock(countdown.status === "running");

  useCountdownShortcuts({ ...countdown, locked: controlLock.locked });

  // Live sharing: pushes each state change to the server while a share
  // link is active. Runs regardless of focus view; only the panel's UI is
  // hidden there.
  const liveShare = useLiveCountdownShare({
    status: countdown.status,
    durationMs: countdown.durationMs,
    targetEndAt: countdown.targetEndAt,
    remainingMs: countdown.remainingMs,
  });

  const announcement = useCountdownAnnouncement(countdown.status, countdown.remainingMs);

  const [alarmStopped, setAlarmStopped] = useState(false);

  // Resets "stopped" as soon as a new completion begins — adjusted during
  // render (comparing against a tracked previous status), not in an
  // effect, the same pattern used throughout this app for state derived
  // from a changing input (see use-stopwatch.ts / countdown-app's own
  // announcement hook below).
  const [previousStatusForAlarm, setPreviousStatusForAlarm] = useState(countdown.status);
  if (countdown.status !== previousStatusForAlarm) {
    setPreviousStatusForAlarm(countdown.status);
    if (countdown.status === "completed") {
      setAlarmStopped(false);
    }
  }

  // Starts the repeating alarm exactly once per transition into
  // "completed" — the effect only re-runs when `status` actually changes,
  // so a stray re-render can't restart it. The cleanup function is what
  // silences it: React runs cleanup both when `status` changes away from
  // "completed" (covering Restart, Reset/"Set new timer", and starting a
  // new timer, since all of those necessarily leave "completed" first) and
  // on unmount — one mechanism satisfying both requirements, rather than
  // two separately-tracked ones. See docs/ARCHITECTURE.md, "Timing engine
  // principles" for the analysis of why the underlying render-time
  // completion transition (in use-countdown.ts) is safe under Strict Mode,
  // repeated restart/complete cycles, and background-tab return — this
  // effect only reacts to that transition, it doesn't change it.
  useEffect(() => {
    if (countdown.status === "completed") {
      sound.startAlarm();
    }
    return () => {
      sound.stopAlarm();
    };
    // sound.startAlarm/stopAlarm are stable identities that change with
    // soundId/ringDuration, but only the *status transition* should
    // trigger (re)starting the alarm — not an incidental settings change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown.status]);

  // Escape stops an actively-ringing alarm — but only when focus view
  // isn't active, since Escape already means "exit focus view" there
  // (useFocusView). Overloading the same key for two things at once would
  // be unpredictable, so this simply doesn't apply in that context; the
  // Stop sound button below remains available either way.
  useEffect(() => {
    if (countdown.status !== "completed" || focusView.isFocusView) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        sound.stopAlarm();
        setAlarmStopped(true);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
    // sound.stopAlarm is a stable identity (see use-completion-sound.ts);
    // `sound` itself is a fresh object every render, so depending on the
    // whole object would re-attach this listener on every render instead
    // of only when status/focus view actually change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown.status, focusView.isFocusView, sound.stopAlarm]);

  const isConfiguring = countdown.status === "configuring";
  const isCompleted = countdown.status === "completed";
  // Static, not tracking live playback — showing "Stop sound" after the
  // alarm has already finished on its own is harmless (the click is just a
  // no-op), and avoids needing the alarm session to report progress back
  // into React. "Once" is excluded since it finishes in well under a
  // second — not worth a dedicated stop action.
  const showStopSound =
    isCompleted && !alarmStopped && sound.soundId !== "none" && sound.ringDuration !== "once";

  const handleStart = () => {
    sound.primeAudio();
    countdown.start();
  };

  const handleStopSound = () => {
    sound.stopAlarm();
    setAlarmStopped(true);
  };

  return (
    <section
      ref={containerRef}
      aria-label="Countdown timer"
      tabIndex={-1}
      data-timer-accent={timerAccent.accent}
      className={
        focusView.isFocusView
          ? `fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto ${focusViewBackgroundClass(focusView.isOverlay)} px-6 py-8 outline-none`
          : // pt-16 on phones too: the top-right toolbar (40px tall at top-4)
            // ends at 56px, so the heading needs to start below it.
            "relative mx-auto flex w-full max-w-xl flex-col items-center px-6 pb-8 pt-16 sm:pb-10"
      }
    >
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
        <ControlLockButton
          available={countdown.status === "running"}
          locked={controlLock.locked}
          onLock={controlLock.lock}
          onUnlock={controlLock.unlock}
        />
        <SoundMenu
          soundId={sound.soundId}
          onSelect={sound.setSoundId}
          onPreview={sound.previewSound}
          ringDuration={sound.ringDuration}
          onSelectRingDuration={sound.setRingDuration}
          onPrime={sound.primeAudio}
        />
        <button
          type="button"
          onClick={focusView.toggle}
          aria-label={focusView.isFocusView ? "Exit focus view" : "Enter focus view"}
          className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
        >
          {focusView.isFocusView ? (
            <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <Maximize2 className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>
      </div>

      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Countdown Timer</h1>

      {!focusView.isFocusView && (
        <div className="mt-3">
          <TimerColourSelector value={timerAccent.accent} onChange={timerAccent.setAccent} />
        </div>
      )}

      {isCompleted && (
        <div className="mt-3 flex animate-[completion-in_400ms_ease-out] flex-col items-center gap-2">
          <p className="flex items-center gap-1.5 text-base font-semibold text-accent">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            Time&apos;s up
          </p>
          {showStopSound && (
            <button
              type="button"
              onClick={handleStopSound}
              className="text-xs font-medium text-foreground-muted underline underline-offset-4 transition-colors duration-150 hover:text-foreground"
            >
              Stop sound
            </button>
          )}
        </div>
      )}

      {isConfiguring ? (
        <div className="mt-8 flex w-full flex-col items-center gap-5">
          <DurationPresets durationMs={countdown.durationMs} onSelect={countdown.configure} />
          <p className="text-xs font-medium uppercase tracking-wide text-foreground-muted">
            or set a custom duration
          </p>
          <DurationEditor durationMs={countdown.durationMs} onChange={countdown.configure} />
        </div>
      ) : (
        <CountdownDisplay
          remainingMs={countdown.remainingMs}
          durationMs={countdown.durationMs}
          isCompleted={isCompleted}
          size={focusView.isFocusView ? "focus" : "default"}
        />
      )}

      <LockableControls locked={controlLock.locked}>
        <CountdownControls
          status={countdown.status}
          size={focusView.isFocusView ? "focus" : "default"}
          onStart={handleStart}
          onPause={countdown.pause}
          onResume={countdown.resume}
          onReset={countdown.reset}
          onRestart={countdown.restart}
        />
      </LockableControls>

      {!focusView.isFocusView && (
        <LiveSharePanel
          canShare={countdown.status === "running" || countdown.status === "paused"}
          status={liveShare.status}
          url={liveShare.share?.url ?? null}
          error={liveShare.error}
          syncFailing={liveShare.syncFailing}
          stopState={liveShare.stopState}
          onShare={liveShare.startSharing}
          onStopSharing={liveShare.stopSharing}
        />
      )}

      {/* Announces discrete state changes only (started/paused/completed/reset) —
          never the continuously ticking display. */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}

// Adjusts state during render when status changes since the last render —
// the same pattern as the stopwatch's announcement (see
// src/components/stopwatch/stopwatch-app.tsx), not a useEffect that calls
// setState.
function useCountdownAnnouncement(status: string, remainingMs: number) {
  const [announcement, setAnnouncement] = useState("");
  const [previousStatus, setPreviousStatus] = useState(status);

  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (status === "running") setAnnouncement("Running");
    else if (status === "paused") setAnnouncement(`Paused at ${formatDurationForAnnouncement(remainingMs)}`);
    else if (status === "completed") setAnnouncement("Timer complete");
    else setAnnouncement("Reset");
  }

  return announcement;
}
