"use client";

import { useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { useStopwatch } from "@/hooks/use-stopwatch";
import { useStopwatchShortcuts } from "@/hooks/use-stopwatch-shortcuts";
import { useStopwatchDisplayMode } from "@/hooks/use-stopwatch-display-mode";
import { useStopwatchAnalogFace } from "@/hooks/use-stopwatch-analog-face";
import { useStopwatchAnalogAccent } from "@/hooks/use-stopwatch-analog-accent";
import { useFocusView } from "@/hooks/use-focus-view";
import { useStopwatchDigitalWorkspace, useStopwatchAnalogWorkspace } from "@/hooks/use-stopwatch-workspace-geometry";
import { useWorkspaceBounds } from "@/hooks/use-workspace-bounds";
import {
  DIGITAL_WIDGET_CONSTRAINTS,
  DEFAULT_DIGITAL_WIDGET_GEOMETRY,
  ANALOG_WIDGET_CONSTRAINTS,
  DEFAULT_ANALOG_WIDGET_GEOMETRY,
} from "@/lib/workspace/workspace-geometry";
import { resolveDigitalWorkspacePresentationVariables } from "@/lib/workspace/digital-workspace-presentation";
import { resolveAnalogWorkspacePresentationVariables } from "@/lib/workspace/analog-workspace-presentation";
import { formatDurationForAnnouncement } from "@/lib/timing/format";
import { StopwatchDisplay } from "./stopwatch-display";
import { StopwatchControls } from "./stopwatch-controls";
import { LapList } from "./lap-list";
import { ShortcutsHint } from "./shortcuts-hint";
import { DisplayModeToggle } from "./display-mode-toggle";
import { AnalogFaceSelector } from "@/components/analog/analog-face-selector";
import { AnalogAccentSelector } from "@/components/analog/analog-accent-selector";
import { WorkspaceWidget } from "@/components/workspace/workspace-widget";
import { LiveSharePanel } from "@/components/countdown/live-share-panel";
import { useLiveStopwatchShare } from "@/hooks/use-live-stopwatch-share";

// A stable, module-level adapter (not recreated every render) between
// `resolveDigitalWorkspacePresentationVariables`'s two-argument
// signature and the single-object shape `WorkspaceWidget`'s generic
// `resolvePresentationVariables` prop expects.
function resolveDigitalWorkspaceCssVariables({ widthPx, heightPx }: { widthPx: number; heightPx: number }) {
  return resolveDigitalWorkspacePresentationVariables(widthPx, heightPx);
}

// Same adapter shape, for the Analog Focus Workspace (Phase 6F4).
function resolveAnalogWorkspaceCssVariables({ widthPx, heightPx }: { widthPx: number; heightPx: number }) {
  return resolveAnalogWorkspacePresentationVariables(widthPx, heightPx);
}

export function StopwatchApp() {
  const stopwatch = useStopwatch();
  const displayMode = useStopwatchDisplayMode();
  const analogFace = useStopwatchAnalogFace();
  const analogAccent = useStopwatchAnalogAccent();
  const containerRef = useRef<HTMLDivElement>(null);
  const focusView = useFocusView(containerRef);
  const digitalWorkspace = useStopwatchDigitalWorkspace();
  const analogWorkspace = useStopwatchAnalogWorkspace();
  const isDigitalWorkspaceActive = focusView.isFocusView && displayMode.mode === "digital";
  const isAnalogWorkspaceActive = focusView.isFocusView && displayMode.mode === "analog";
  // One shared bounds measurement for whichever workspace (Digital or
  // Analog — mutually exclusive by `displayMode.mode`) is currently
  // active, rather than two independent `ResizeObserver` instances
  // measuring the exact same container. Digital's own measured value is
  // byte-for-byte identical either way — this only avoids a redundant
  // second observer, never changes what Digital sees.
  const workspaceBounds = useWorkspaceBounds(containerRef, isDigitalWorkspaceActive || isAnalogWorkspaceActive);

  useStopwatchShortcuts(stopwatch);

  // Live sharing (elapsed time and running/paused only — laps stay here).
  // Runs in every view; only the panel is hidden in focus view.
  const liveShare = useLiveStopwatchShare(stopwatch);

  const announcement = useStopwatchAnnouncement(stopwatch.status, stopwatch.laps, stopwatch.elapsedMs);

  return (
    <section
      ref={containerRef}
      aria-label="Stopwatch"
      tabIndex={-1}
      className={
        focusView.isFocusView
          ? "fixed inset-0 z-50 flex flex-col items-center justify-center overflow-y-auto bg-background px-6 py-8 outline-none"
          : "relative mx-auto flex w-full max-w-xl flex-col items-center px-6 py-12 sm:py-16"
      }
    >
      <button
        type="button"
        onClick={focusView.toggle}
        aria-label={focusView.isFocusView ? "Exit focus workspace" : "Focus workspace"}
        title={focusView.isFocusView ? "Exit focus workspace" : "Focus workspace"}
        className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
      >
        {focusView.isFocusView ? (
          <Minimize2 className="h-[18px] w-[18px]" aria-hidden="true" />
        ) : (
          <Maximize2 className="h-[18px] w-[18px]" aria-hidden="true" />
        )}
      </button>

      {!isDigitalWorkspaceActive && !isAnalogWorkspaceActive && (
        <h1 className="text-sm font-medium uppercase tracking-wide text-accent">
          Stopwatch
        </h1>
      )}

      {!focusView.isFocusView && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <DisplayModeToggle mode={displayMode.mode} onChange={displayMode.setMode} />
            {displayMode.mode === "analog" && (
              <AnalogFaceSelector face={analogFace.face} onChange={analogFace.setFace} ariaLabel="Stopwatch analog face" />
            )}
          </div>
          {/* A second, visually quieter row — kept separate from the mode/
              face row above rather than squeezed into it, per the approved
              Phase 6E5.3 placement. */}
          {displayMode.mode === "analog" && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-foreground-muted" aria-hidden="true">
                Accent
              </span>
              <AnalogAccentSelector
                value={analogAccent.accent}
                onChange={analogAccent.setAccent}
                ariaLabel="Stopwatch analog accent"
              />
            </div>
          )}
        </div>
      )}

      {isDigitalWorkspaceActive ? (
        <WorkspaceWidget
          workspace={digitalWorkspace.workspace}
          onWorkspaceChange={digitalWorkspace.setWorkspace}
          bounds={workspaceBounds}
          constraints={DIGITAL_WIDGET_CONSTRAINTS}
          defaultGeometry={DEFAULT_DIGITAL_WIDGET_GEOMETRY}
          resolvePresentationVariables={resolveDigitalWorkspaceCssVariables}
        >
          <h1 className="mb-2 text-sm font-medium uppercase tracking-wide text-accent">
            Stopwatch
          </h1>

          <StopwatchDisplay
            elapsedMs={stopwatch.elapsedMs}
            mode={displayMode.mode}
            face={analogFace.face}
            accent={analogAccent.accent}
            size="focus"
          />

          <StopwatchControls
            status={stopwatch.status}
            size="focus"
            cssGap
            onStart={stopwatch.start}
            onPause={stopwatch.pause}
            onResume={stopwatch.resume}
            onLap={stopwatch.lap}
            onReset={stopwatch.reset}
          />
        </WorkspaceWidget>
      ) : isAnalogWorkspaceActive ? (
        <WorkspaceWidget
          workspace={analogWorkspace.workspace}
          onWorkspaceChange={analogWorkspace.setWorkspace}
          bounds={workspaceBounds}
          constraints={ANALOG_WIDGET_CONSTRAINTS}
          defaultGeometry={DEFAULT_ANALOG_WIDGET_GEOMETRY}
          resolvePresentationVariables={resolveAnalogWorkspaceCssVariables}
        >
          <h1 className="mb-2 text-sm font-medium uppercase tracking-wide text-accent">
            Stopwatch
          </h1>

          <StopwatchDisplay
            elapsedMs={stopwatch.elapsedMs}
            mode={displayMode.mode}
            face={analogFace.face}
            accent={analogAccent.accent}
            size="focus"
            workspaceDialSize
          />

          <StopwatchControls
            status={stopwatch.status}
            size="focus"
            onStart={stopwatch.start}
            onPause={stopwatch.pause}
            onResume={stopwatch.resume}
            onLap={stopwatch.lap}
            onReset={stopwatch.reset}
          />
        </WorkspaceWidget>
      ) : (
        <>
          <StopwatchDisplay
            elapsedMs={stopwatch.elapsedMs}
            mode={displayMode.mode}
            face={analogFace.face}
            accent={analogAccent.accent}
            size={focusView.isFocusView ? "focus" : "default"}
          />

          <StopwatchControls
            status={stopwatch.status}
            size={focusView.isFocusView ? "focus" : "default"}
            onStart={stopwatch.start}
            onPause={stopwatch.pause}
            onResume={stopwatch.resume}
            onLap={stopwatch.lap}
            onReset={stopwatch.reset}
          />
        </>
      )}

      {/* Same panel as Countdown and Pomodoro (Copy link, QR, Stop sharing). */}
      {!focusView.isFocusView && (
        <LiveSharePanel
          canShare={liveShare.canShare}
          status={liveShare.status}
          url={liveShare.share?.url ?? null}
          error={liveShare.error}
          syncFailing={liveShare.syncFailing}
          stopState={liveShare.stopState}
          onShare={liveShare.startSharing}
          onStopSharing={liveShare.stopSharing}
        />
      )}

      {!focusView.isFocusView && <ShortcutsHint />}
      {!focusView.isFocusView && <LapList laps={stopwatch.laps} />}

      {/* Announces discrete state changes only (start/pause/resume/reset/lap) —
          never the continuously ticking display, which would otherwise be
          read aloud dozens of times a second. */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}

// Adjusts state during render when status/laps change since the last render
// (comparing against useState-tracked previous values), rather than in a
// useEffect — the pattern React's own docs recommend for "state derived from
// a prop change", since it avoids committing an extra, momentarily-stale
// render before an effect would otherwise correct it.
function useStopwatchAnnouncement(
  status: "idle" | "running" | "paused",
  laps: { lapNumber: number; cumulativeMs: number }[],
  elapsedMs: number,
) {
  const [announcement, setAnnouncement] = useState("");
  const [previousStatus, setPreviousStatus] = useState(status);
  const [previousLapCount, setPreviousLapCount] = useState(laps.length);

  if (status !== previousStatus) {
    setPreviousStatus(status);
    if (status === "running") setAnnouncement("Running");
    else if (status === "paused") setAnnouncement(`Paused at ${formatDurationForAnnouncement(elapsedMs)}`);
    else setAnnouncement("Reset");
  }

  if (laps.length !== previousLapCount) {
    setPreviousLapCount(laps.length);
    const latestLap = laps[0];
    if (latestLap) {
      setAnnouncement(`Lap ${latestLap.lapNumber}, ${formatDurationForAnnouncement(latestLap.cumulativeMs)}`);
    }
  }

  return announcement;
}
