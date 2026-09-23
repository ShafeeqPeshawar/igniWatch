"use client";

import { MoveDiagonal2 } from "lucide-react";
import { useId, type KeyboardEvent, type PointerEvent } from "react";
import { WORKSPACE_CONTROL_BUTTON_CLASSES, WORKSPACE_CONTROL_ICON_CLASSES } from "./workspace-control-button-classes";

type WorkspaceResizeHandleProps = {
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => void;
  /** Arrow-key Resize (Phase 6F5) — see WorkspaceWidget's own doc comment for why this is a discrete commit, not a gesture. */
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
};

// Bottom-right only — reused unmodified for Analog's square resize (Phase
// 6F4), whose aspect-lock is entirely a `constraints`/geometry-layer
// concern (see workspace-interaction.ts), not something this handle needs
// to know about. Hidden below `sm` alongside the drag handle.
//
// `-bottom-7 -right-7` (28px, up from 6F3.1's -4/16px — Phase 6F3.6): see
// WorkspaceDragHandle's comment — human review found the original offset
// crowded the Stopwatch controls capsule at the workspace's minimum
// resized size.
export function WorkspaceResizeHandle(props: WorkspaceResizeHandleProps) {
  const instructionsId = useId();
  return (
    <>
      <button
        type="button"
        aria-label="Resize workspace"
        aria-describedby={instructionsId}
        title="Resize workspace"
        className={`${WORKSPACE_CONTROL_BUTTON_CLASSES} -bottom-7 -right-7`}
        style={{ cursor: "nwse-resize" }}
        onPointerDown={props.onPointerDown}
        onPointerMove={props.onPointerMove}
        onPointerUp={props.onPointerUp}
        onPointerCancel={props.onPointerCancel}
        onKeyDown={props.onKeyDown}
      >
        <MoveDiagonal2 className={WORKSPACE_CONTROL_ICON_CLASSES} aria-hidden="true" />
      </button>
      {/* Screen-reader-only (Phase 6F5) — deliberately not a visible help panel; see docs/ARCHITECTURE.md. */}
      <span id={instructionsId} className="sr-only">
        Use arrow keys to resize. Hold Shift for a larger step.
      </span>
    </>
  );
}
