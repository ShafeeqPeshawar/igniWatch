"use client";

import { MoveDiagonal2 } from "lucide-react";
import type { PointerEvent } from "react";
import { WORKSPACE_CONTROL_BUTTON_CLASSES, WORKSPACE_CONTROL_ICON_CLASSES } from "./workspace-control-button-classes";

type WorkspaceResizeHandleProps = {
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => void;
};

// Bottom-right only, per the 6F3 scope (free resize; Analog's aspect-lock
// UI is a later phase). Hidden below `sm` alongside the drag handle.
//
// `-bottom-7 -right-7` (28px, up from 6F3.1's -4/16px — Phase 6F3.6): see
// WorkspaceDragHandle's comment — human review found the original offset
// crowded the Stopwatch controls capsule at the workspace's minimum
// resized size.
export function WorkspaceResizeHandle(props: WorkspaceResizeHandleProps) {
  return (
    <button
      type="button"
      aria-label="Resize stopwatch"
      className={`${WORKSPACE_CONTROL_BUTTON_CLASSES} -bottom-7 -right-7`}
      style={{ cursor: "nwse-resize" }}
      onPointerDown={props.onPointerDown}
      onPointerMove={props.onPointerMove}
      onPointerUp={props.onPointerUp}
      onPointerCancel={props.onPointerCancel}
    >
      <MoveDiagonal2 className={WORKSPACE_CONTROL_ICON_CLASSES} aria-hidden="true" />
    </button>
  );
}
