"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Maximize2, Minimize2 } from "lucide-react";
import { usePomodoro } from "@/hooks/use-pomodoro";
import { usePomodoroShortcuts } from "@/hooks/use-pomodoro-shortcuts";
import { focusViewBackgroundClass, useFocusView } from "@/hooks/use-focus-view";
import { useCompletionSound } from "@/hooks/use-completion-sound";
import { formatDurationForAnnouncement } from "@/lib/timing/format";
import type { PomodoroPhase, PomodoroStatus } from "@/lib/timing/pomodoro";
import { PomodoroDisplay } from "./pomodoro-display";
import { PomodoroControls } from "./pomodoro-controls";
import { SessionPresets } from "./session-presets";
import { SessionPlanEditor } from "./session-plan-editor";
import { SessionProgress } from "./session-progress";
import { SoundMenu } from "@/components/audio/sound-menu";
import { LiveSharePanel } from "@/components/countdown/live-share-panel";
import { usePomodoroLongBreakShare } from "@/hooks/use-pomodoro-long-break-share";
import { TimerColourSelector } from "@/components/theme/timer-colour-selector";
import { useTimerAccent } from "@/hooks/use-timer-accent";
import { useTimerControlLock } from "@/hooks/use-timer-control-lock";
import { ControlLockButton, LockableControls } from "@/components/timer-controls/control-lock";

export function PomodoroApp() {
  const pomodoro = usePomodoro();
  const sound = useCompletionSound();
  const containerRef = useRef<HTMLDivElement>(null);
  const focusView = useFocusView(containerRef);
  const timerAccent = useTimerAccent();

  // Gates the "Start" action only — every other control (Pause/Resume/
  // Skip/Restart/etc.) is unaffected, since only an unstarted Custom plan
  // can ever hold a field the user hasn't finished correcting yet. See
  // SessionPlanEditor's `onValidityChange`.
  const [isCustomPlanValid, setIsCustomPlanValid] = useState(true);
  const canStart = pomodoro.presetId !== "custom" || isCustomPlanValid;

  const handleStart = () => {
    if (!canStart) return;
    sound.primeAudio();
    pomodoro.start();
  };

  // Space is this page's own "primary action" shortcut (see
  // use-pomodoro-shortcuts.ts) — routed through the same `handleStart`
  // guard the Start button's `disabled` state uses, not the engine's raw
  // `pomodoro.start`, so an invalid Custom plan can't be started by
  // keyboard either. `isTypingTarget` already keeps Space from firing at
  // all while focus is inside one of the plan fields themselves.
  // Live sharing of a long break (see usePomodoroLongBreakShare). Skip and
  // End session are the owner's early exits from a long break; they note
  // it first so the viewer can say the break was ended early.
  const longBreakShare = usePomodoroLongBreakShare(pomodoro);
  const { noteEarlyEnd } = longBreakShare;
  const { skip, end } = pomodoro;
  // Memoized: the shortcut hook re-attaches its key listener whenever
  // `skip` changes identity, and this component re-renders every frame
  // while a phase is running.
  const handleSkip = useCallback(() => {
    noteEarlyEnd();
    skip();
  }, [noteEarlyEnd, skip]);
  const handleEnd = useCallback(() => {
    noteEarlyEnd();
    end();
  }, [noteEarlyEnd, end]);

  // "Lock controls": tab-local. Released when the timer stops running: a
  // phase ending in "awaiting-start" or the session completing. With
  // auto-start on, phases chain while running, so the lock stays on.
  const controlLock = useTimerControlLock(pomodoro.status === "running");

  usePomodoroShortcuts({
    status: pomodoro.status,
    start: handleStart,
    pause: pomodoro.pause,
    resume: pomodoro.resume,
    beginNext: pomodoro.beginNext,
    skip: handleSkip,
    locked: controlLock.locked,
  });

  const announcement = usePomodoroAnnouncement(
    pomodoro.status,
    pomodoro.phase,
    pomodoro.focusPeriodsElapsed,
    pomodoro.remainingMs,
  );

  const [alarmStopped, setAlarmStopped] = useState(false);
  const [previousStatusForAlarm, setPreviousStatusForAlarm] = useState(pomodoro.status);
  if (pomodoro.status !== previousStatusForAlarm) {
    setPreviousStatusForAlarm(pomodoro.status);
    if (pomodoro.status === "completed") {
      setAlarmStopped(false);
    }
  }

  // Ordinary phase transitions (entering "awaiting-start") always ring
  // once, ignoring the user's stored ring-duration preference — see
  // docs/ARCHITECTURE.md. Only the final overall completion uses that
  // preference in full, which is why "Stop sound" exists below (a
  // repeating alarm needs a way to be silenced). The cleanup here stops it
  // the moment status leaves "completed" (Restart, New session) or the
  // component unmounts — one mechanism for both, same as CountdownApp's.
  useEffect(() => {
    if (pomodoro.status === "awaiting-start") {
      sound.startAlarm("once");
    } else if (pomodoro.status === "completed") {
      sound.startAlarm();
    }
    return () => {
      sound.stopAlarm();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pomodoro.status, pomodoro.phase]);

  const isConfiguring = pomodoro.status === "configuring";
  const isAwaitingStart = pomodoro.status === "awaiting-start";
  const isCompleted = pomodoro.status === "completed";

  const showStopSound = isCompleted && !alarmStopped && sound.soundId !== "none" && sound.ringDuration !== "once";

  const handleStopSound = () => {
    sound.stopAlarm();
    setAlarmStopped(true);
  };

  const focusedMinutes = Math.round((pomodoro.completedFocusSessions * pomodoro.plan.focusMs) / 60_000);

  return (
    <section
      ref={containerRef}
      aria-label="Pomodoro timer"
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
          available={pomodoro.status === "running"}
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

      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Pomodoro Timer</h1>

      {!focusView.isFocusView && (
        <div className="mt-3">
          <TimerColourSelector value={timerAccent.accent} onChange={timerAccent.setAccent} />
        </div>
      )}

      {/* Phase 9H layout-stability fix, round 2: this line is now always
          rendered (not conditionally mounted) across every status where
          it's genuinely relevant — running/paused/awaiting-start, the
          same three statuses PomodoroControls' own left secondary slot is
          scoped to, since these are exactly the statuses a Skip/Start
          click can move between. Only its *visibility* toggles on
          `isAwaitingStart`; its line height is reserved the whole time,
          so entering/leaving "awaiting-start" no longer pushes
          SessionProgress/the display/the controls/the divider/the SEO
          content below up or down — confirmed via human testing to be a
          second, independent contributor to the reported shift, separate
          from (and in addition to) PomodoroControls' own fix.
          "completed"/"configuring" intentionally don't reserve this line
          at all: both already replace this entire section of the page
          with their own, structurally different content (the completion
          summary; the presets/editor), so matching this one line's
          presence against them would not meaningfully stabilize anything
          and would only add a permanently empty gap to two screens that
          never show this message in the first place. `aria-hidden`
          mirrors `SecondarySlot`'s own inert-state treatment: a screen
          reader must never hear "Break complete" while a focus session
          is still running. */}
      {!isConfiguring && !isCompleted && (
        <p
          className={`mt-4 flex items-center gap-1.5 text-sm font-medium text-foreground ${isAwaitingStart ? "" : "invisible"}`}
          aria-hidden={isAwaitingStart ? undefined : "true"}
        >
          <CheckCircle2 className="h-4 w-4 text-accent" aria-hidden="true" />
          {pomodoro.phase === "focus" ? "Break complete" : "Focus complete"}
        </p>
      )}

      {isCompleted && (
        <div className="mt-4 flex animate-[completion-in_400ms_ease-out] flex-col items-center gap-2">
          <p className="flex items-center gap-1.5 text-base font-semibold text-accent">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            Session complete
          </p>
          <p className="text-sm text-foreground-muted">
            {pomodoro.completedFocusSessions} focus session{pomodoro.completedFocusSessions === 1 ? "" : "s"} ·{" "}
            {focusedMinutes} minutes focused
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
        <div className="mt-8 flex w-full flex-col items-center gap-6">
          <SessionPresets presetId={pomodoro.presetId} currentPlan={pomodoro.plan} onSelect={pomodoro.selectPreset} />
          {pomodoro.presetId === "custom" && (
            <div className="flex w-full flex-col items-center gap-2">
              <SessionPlanEditor
                plan={pomodoro.plan}
                onChange={(plan) => pomodoro.selectPreset("custom", plan)}
                onValidityChange={setIsCustomPlanValid}
              />
              {/* Always rendered (reserving its line height) so entering/
                  leaving an invalid-field state never shifts AutoStartToggle
                  or the controls below — same convention as every other
                  conditional note on this page. */}
              <p aria-live="polite" className={`text-xs text-foreground-muted ${canStart ? "invisible" : ""}`}>
                {canStart ? " " : "Fix the highlighted session plan fields above to start."}
              </p>
            </div>
          )}
          <AutoStartToggle autoStart={pomodoro.autoStart} onToggle={pomodoro.toggleAutoStart} />
        </div>
      ) : (
        <>
          {!isCompleted && (
            <SessionProgress
              phase={pomodoro.phase}
              focusPeriodsElapsed={pomodoro.focusPeriodsElapsed}
              focusSessionsTarget={pomodoro.plan.focusSessionsTarget}
            />
          )}
          <div className="mt-8 sm:mt-10">
            <PomodoroDisplay
              remainingMs={pomodoro.remainingMs}
              phase={pomodoro.phase}
              plan={pomodoro.plan}
              isAwaitingStart={isAwaitingStart}
              isCompleted={isCompleted}
              size={focusView.isFocusView ? "focus" : "default"}
            />
          </div>
        </>
      )}

      <LockableControls locked={controlLock.locked}>
        <PomodoroControls
          status={pomodoro.status}
          phase={pomodoro.phase}
          size={focusView.isFocusView ? "focus" : "default"}
          canStart={canStart}
          onStart={handleStart}
          onPause={pomodoro.pause}
          onResume={pomodoro.resume}
          onBeginNext={pomodoro.beginNext}
          onSkip={handleSkip}
          onEnd={handleEnd}
          onRestart={pomodoro.restart}
        />
      </LockableControls>

      {/* Same panel as Countdown (Copy link, QR, Stop sharing). Offered
          only during a running/paused long break; once shared it stays
          until stopped, even after the break ends, so the owner can still
          stop the link. */}
      {!focusView.isFocusView && (
        <LiveSharePanel
          canShare={longBreakShare.canShare}
          status={longBreakShare.status}
          url={longBreakShare.share?.url ?? null}
          error={longBreakShare.error}
          syncFailing={longBreakShare.syncFailing}
          stopState={longBreakShare.stopState}
          onShare={longBreakShare.startSharing}
          onStopSharing={longBreakShare.stopSharing}
        />
      )}

      {/* Announces discrete state changes only — never the continuously
          ticking display, and never once per repetition of a phase's
          transition sound. */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}

type AutoStartToggleProps = {
  autoStart: boolean;
  onToggle: () => void;
};

function AutoStartToggle({ autoStart, onToggle }: AutoStartToggleProps) {
  return (
    <div className="flex flex-col items-center gap-2">
      <p className="text-xs font-medium uppercase tracking-wide text-foreground-muted">Auto-start next phase</p>
      <div
        role="group"
        aria-label="Auto-start next phase"
        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1"
      >
        <button
          type="button"
          onClick={() => autoStart && onToggle()}
          aria-pressed={!autoStart}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
            !autoStart ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
          }`}
        >
          Off
        </button>
        <button
          type="button"
          onClick={() => !autoStart && onToggle()}
          aria-pressed={autoStart}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
            autoStart ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
          }`}
        >
          On
        </button>
      </div>
    </div>
  );
}

// Adjusts state during render when status/phase changes since the last
// render — the same pattern used by every other tool's announcement (see
// stopwatch-app.tsx / countdown-app.tsx), not a useEffect that calls
// setState. Auto-start chaining through multiple phases in one resolution
// only changes (status, phase) once per settle, so this can't spam.
function usePomodoroAnnouncement(
  status: PomodoroStatus,
  phase: PomodoroPhase,
  focusPeriodsElapsed: number,
  remainingMs: number,
) {
  const [announcement, setAnnouncement] = useState("");
  const key = `${status}:${phase}`;
  const [previousKey, setPreviousKey] = useState(key);

  if (key !== previousKey) {
    setPreviousKey(key);
    if (status === "running" && phase === "focus") {
      setAnnouncement(`Focus session ${focusPeriodsElapsed + 1} started`);
    } else if (status === "running") {
      setAnnouncement(`${phase === "short-break" ? "Short break" : "Long break"} started`);
    } else if (status === "paused") {
      setAnnouncement(`Paused at ${formatDurationForAnnouncement(remainingMs)}`);
    } else if (status === "awaiting-start") {
      setAnnouncement(
        phase === "focus"
          ? "Break complete. Ready to start the next focus session."
          : "Focus complete. Ready to start your break.",
      );
    } else if (status === "completed") {
      setAnnouncement("Pomodoro session complete");
    } else {
      setAnnouncement("Session reset");
    }
  }

  return announcement;
}
