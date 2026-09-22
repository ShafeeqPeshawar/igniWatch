"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import {
  resolveEffectiveGeometry,
  resolvePixelPosition,
  type StopwatchWorkspaceState,
  type WidgetConstraints,
  type WidgetGeometry,
  type WorkspaceBounds,
} from "@/lib/workspace/workspace-geometry";
import {
  computeGeometryAfterDrag,
  computeGeometryAfterResize,
  resolveResetWorkspaceState,
} from "@/lib/workspace/workspace-interaction";
import { WorkspaceDragHandle } from "./workspace-drag-handle";
import { WorkspaceResizeHandle } from "./workspace-resize-handle";
import { WorkspaceLockToggle } from "./workspace-lock-toggle";
import { WorkspaceResetButton } from "./workspace-reset-button";

type Gesture = {
  kind: "drag" | "resize";
  startGeometry: WidgetGeometry;
  startClientX: number;
  startClientY: number;
};

type WorkspaceWidgetProps = {
  workspace: StopwatchWorkspaceState;
  onWorkspaceChange: (next: StopwatchWorkspaceState) => void;
  bounds: WorkspaceBounds;
  constraints: WidgetConstraints;
  defaultGeometry: WidgetGeometry;
  /**
   * Pure: given the widget's effective pixel size, returns the CSS
   * custom properties (`{ "--name": "123px" }`) a caller's presentation
   * depends on — e.g. Digital's `resolveDigitalWorkspacePresentationVariables`
   * (Phase 6F3.4). Called both while building the root element's normal
   * React `style` (every render) and imperatively, via direct DOM writes,
   * on every `pointermove` during an active gesture (see the module
   * comment below) — the same pure calculation drives both paths, so
   * there is exactly one authoritative source for "what does this size
   * look like." `WorkspaceWidget` itself stays agnostic to what these
   * properties mean; it only ever merges a returned string map into a
   * style object.
   */
  resolvePresentationVariables?: (effectiveSize: { widthPx: number; heightPx: number }) => Record<string, string>;
  children: ReactNode;
};

/**
 * A precision timer that can be positioned, not a draggable application
 * window: no title bar, no permanent bounding box, no shadowed panel
 * around the content itself. The only visible chrome is a handful of
 * small icon buttons at the corners, matching the existing focus-view
 * toggle button's own visual language (docs/UI-UX.md, Phase 6F3). The
 * caller passes the "STOPWATCH" eyebrow, the digits, and the controls
 * capsule together as `children`, so the whole composition travels as
 * one unit when the widget is moved (Phase 6F3.1).
 *
 * **Live drag/resize presentation bypasses React entirely (Phase
 * 6F3.4).** 6F3.2/6F3.3 drove both the widget's own position/size *and*
 * the Digital instrument's presentation from React state updated on
 * every `pointermove` — correct in behaviour, but human real-browser
 * testing on a running Stopwatch found brief, periodic freezes of both
 * the resize motion and the (unrelated, RAF-driven) elapsed-time
 * counter. The cause: `StopwatchApp` already re-renders at ~60Hz while
 * running (`useStopwatch`'s `useSyncExternalStore` subscription to
 * `sharedClockStore`), and a `pointermove`-driven `setState` here added
 * a second, *uncoalesced* re-render source — native pointer events can
 * fire faster than the display can paint — competing for the same main
 * thread. A burst of pointermove-triggered React commits could delay
 * the next scheduled `requestAnimationFrame` callback (the stopwatch's
 * own tick), which is exactly the correlated stutter that was reported.
 *
 * The fix: `pointermove` no longer calls `setState` at all. A gesture's
 * live geometry is computed with the same pure `computeGeometryAfterDrag`/
 * `computeGeometryAfterResize` as before, then applied directly to this
 * component's own root DOM node via `element.style.setProperty` —
 * `--ws-left`/`--ws-top`/`--ws-width`/`--ws-height` plus whatever
 * `resolvePresentationVariables` returns — entirely bypassing React's
 * render/reconciliation/commit cycle. Because the *React-rendered* style
 * value (`effective`, below) never changes during a gesture — it's only
 * derived from `workspace.geometry`, which is untouched until the
 * gesture actually commits — React's own style diffing (which compares
 * old vs. new style values per render, not the live DOM) finds nothing
 * to update on any of the ~60fps stopwatch-driven re-renders that happen
 * *during* a gesture, so it never overwrites/fights the direct DOM
 * writes. `pointerup`/`pointercancel` compute the same final geometry
 * once more and call `onWorkspaceChange` exactly once — the single
 * commit that was already the rule — after which React's next render
 * naturally reflects the same value the direct DOM writes already
 * painted, with no visible jump.
 *
 * `children` went back to being a plain node (from 6F3.2/6F3.3's
 * render-prop): since presentation is now delivered via inherited CSS
 * custom properties rather than React props, nothing downstream needs
 * fresh geometry threaded through on every render anymore.
 *
 * **Gesture-scoped RAF coalescing (Phase 6F3.5).** Even with 6F3.4's
 * fix, human testing on a running Stopwatch still found occasional
 * counter micro-freezes specifically during resize (never move) — the
 * remaining cause was resize's live writes touching several layout-
 * affecting CSS properties (digit font-size, which forces text
 * remeasurement; button dimensions, which forced a flex-layout
 * renegotiation across three sibling buttons) on *every* `pointermove`,
 * which can fire faster than the display paints; a burst of such writes
 * landing in the same window as the concurrent RAF-driven timing tick
 * could still contend for the main thread. Two changes address this
 * together: the live write set itself is now much smaller (see
 * `lib/workspace/digital-workspace-presentation.ts` — controls no
 * longer scale at all), and `pointermove` no longer applies geometry
 * synchronously — it only records the latest pointer coordinates and
 * schedules at most one pending `requestAnimationFrame`; the actual
 * calculation and `style.setProperty` calls happen once per animation
 * frame, using whatever the latest coordinates were by the time that
 * frame runs, so N pointermove events arriving within one frame produce
 * exactly one (smaller) set of layout-affecting writes instead of N.
 * The RAF only exists while a gesture is active — scheduled from
 * `pointermove`, cancelled on `pointerup`/`pointercancel`/unmount —
 * never a second perpetual loop alongside `sharedClockStore`'s.
 *
 * Sized via `min-width`/`min-height` (not a hard `width`/`height`) driven
 * by the resolved geometry's pixel size — the stored/resized geometry is
 * a *floor*, not a cap, so the box can never be forced smaller than what
 * its own content actually needs. This is the structural guard against
 * clipped digits or overlapping controls at a small resolved size, on
 * top of `DIGITAL_WIDGET_CONSTRAINTS`' own minimums
 * (workspace-geometry.ts).
 *
 * Below `sm`, this renders `children` in ordinary document flow with no
 * positioning applied at all — free drag/resize isn't offered on small
 * screens, and every manipulation control is CSS-hidden there, so there
 * is nothing left for this wrapper to do below that breakpoint. Because
 * `resolvePresentationVariables` is always called with this same
 * `bounds`-clamped effective geometry (never the raw persisted value), a
 * narrow mobile viewport always resolves to its own small effective size
 * regardless of whatever was last resized/persisted on a desktop
 * session — mobile's presentation can never inherit a desktop-sized
 * instrument.
 */
export function WorkspaceWidget({
  workspace,
  onWorkspaceChange,
  bounds,
  constraints,
  defaultGeometry,
  resolvePresentationVariables,
  children,
}: WorkspaceWidgetProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const gestureRef = useRef<Gesture | null>(null);
  const pendingFrameRef = useRef<number | null>(null);
  const latestPointerRef = useRef<{ clientX: number; clientY: number } | null>(null);
  const [isGestureActive, setIsGestureActive] = useState(false);

  useEffect(() => {
    return () => {
      if (pendingFrameRef.current !== null) cancelAnimationFrame(pendingFrameRef.current);
    };
  }, []);

  const isMeasured = bounds.widthPx > 0 && bounds.heightPx > 0;
  if (!isMeasured) {
    return <>{children}</>;
  }

  const effective = resolveEffectiveGeometry(workspace.geometry, bounds, constraints);
  const { xPx, yPx } = resolvePixelPosition(effective, bounds);
  const presentationVars = resolvePresentationVariables?.({ widthPx: effective.widthPx, heightPx: effective.heightPx });

  const style = {
    "--ws-left": `${xPx}px`,
    "--ws-top": `${yPx}px`,
    "--ws-width": `${effective.widthPx}px`,
    "--ws-height": `${effective.heightPx}px`,
    ...presentationVars,
  } as CSSProperties;

  // The single place a live gesture's geometry is turned into pixels on
  // screen — called from `pointermove` only, never from React's own
  // render path (see the module comment above for why that separation
  // is the whole point of this phase).
  const applyLiveGeometry = (geometry: WidgetGeometry) => {
    const element = rootRef.current;
    if (!element) return;
    const { xPx: liveXPx, yPx: liveYPx } = resolvePixelPosition(geometry, bounds);
    element.style.setProperty("--ws-left", `${liveXPx}px`);
    element.style.setProperty("--ws-top", `${liveYPx}px`);
    element.style.setProperty("--ws-width", `${geometry.widthPx}px`);
    element.style.setProperty("--ws-height", `${geometry.heightPx}px`);
    const liveVars = resolvePresentationVariables?.({ widthPx: geometry.widthPx, heightPx: geometry.heightPx });
    if (liveVars) {
      for (const [name, value] of Object.entries(liveVars)) {
        element.style.setProperty(name, value);
      }
    }
  };

  const startGesture = (kind: Gesture["kind"], event: ReactPointerEvent<HTMLButtonElement>) => {
    if (workspace.locked) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gestureRef.current = {
      kind,
      startGeometry: effective,
      startClientX: event.clientX,
      startClientY: event.clientY,
    };
    setIsGestureActive(true);
  };

  const handleDragPointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => startGesture("drag", event);
  const handleResizePointerDown = (event: ReactPointerEvent<HTMLButtonElement>) => startGesture("resize", event);

  // Applies whatever the latest pointer position was by the time this
  // animation frame actually runs — never queued, at most one pending
  // frame per gesture (see the module comment above).
  const applyPendingFrame = () => {
    pendingFrameRef.current = null;
    const gesture = gestureRef.current;
    const pointer = latestPointerRef.current;
    if (!gesture || !pointer) return;
    const deltaX = pointer.clientX - gesture.startClientX;
    const deltaY = pointer.clientY - gesture.startClientY;
    const liveGeometry =
      gesture.kind === "drag"
        ? computeGeometryAfterDrag(gesture.startGeometry, bounds, deltaX, deltaY)
        : computeGeometryAfterResize(gesture.startGeometry, bounds, constraints, deltaX, deltaY);
    applyLiveGeometry(liveGeometry);
  };

  const updateGesture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    if (!gestureRef.current) return;
    latestPointerRef.current = { clientX: event.clientX, clientY: event.clientY };
    if (pendingFrameRef.current !== null) return;
    pendingFrameRef.current = requestAnimationFrame(applyPendingFrame);
  };

  const endGesture = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const gesture = gestureRef.current;
    if (!gesture) return;
    if (pendingFrameRef.current !== null) {
      cancelAnimationFrame(pendingFrameRef.current);
      pendingFrameRef.current = null;
    }
    const deltaX = event.clientX - gesture.startClientX;
    const deltaY = event.clientY - gesture.startClientY;
    const nextGeometry =
      gesture.kind === "drag"
        ? computeGeometryAfterDrag(gesture.startGeometry, bounds, deltaX, deltaY)
        : computeGeometryAfterResize(gesture.startGeometry, bounds, constraints, deltaX, deltaY);
    onWorkspaceChange({ ...workspace, geometry: nextGeometry });
    gestureRef.current = null;
    latestPointerRef.current = null;
    setIsGestureActive(false);
  };

  const handleReset = () => onWorkspaceChange(resolveResetWorkspaceState(workspace, defaultGeometry));
  const handleLockToggle = () => onWorkspaceChange({ ...workspace, locked: !workspace.locked });

  return (
    <div
      ref={rootRef}
      className={`static flex w-full flex-col items-center justify-center sm:absolute sm:w-auto sm:min-w-[var(--ws-width)] sm:min-h-[var(--ws-height)] sm:left-[var(--ws-left)] sm:top-[var(--ws-top)] ${
        isGestureActive ? "select-none" : ""
      }`}
      style={style}
    >
      {children}

      {!workspace.locked && (
        <>
          <WorkspaceDragHandle
            onPointerDown={handleDragPointerDown}
            onPointerMove={updateGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
          />
          <WorkspaceResizeHandle
            onPointerDown={handleResizePointerDown}
            onPointerMove={updateGesture}
            onPointerUp={endGesture}
            onPointerCancel={endGesture}
          />
        </>
      )}

      <WorkspaceLockToggle locked={workspace.locked} onToggle={handleLockToggle} />
      <WorkspaceResetButton onReset={handleReset} />
    </div>
  );
}
