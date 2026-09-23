"use client";

import { Move } from "lucide-react";
import { useId, type KeyboardEvent, type PointerEvent } from "react";
import { WORKSPACE_CONTROL_BUTTON_CLASSES, WORKSPACE_CONTROL_ICON_CLASSES } from "./workspace-control-button-classes";

type WorkspaceDragHandleProps = {
  onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerMove: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (event: PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (event: PointerEvent<HTMLButtonElement>) => void;
  /** Arrow-key Move (Phase 6F5) — see WorkspaceWidget's own doc comment for why this is a discrete commit, not a gesture. */
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
};

// Deliberately the ONLY element a drag gesture can start from — never the
// timer digits, the controls, or the widget's empty surface (see
// docs/ARCHITECTURE.md, Phase 6F3). Hidden below `sm` alongside every
// other workspace-manipulation control, since free positioning isn't
// offered on small screens.
//
// `-top-10` (40px, up from 6F3.1's `-top-4`/16px, then 6F3.6's
// `-top-7`/28px — Phase 6F3.7): at the Digital workspace's minimum
// resized size, human review found this handle still competed visually
// with the "STOPWATCH" eyebrow directly beneath it even after 6F3.6's
// increase — because it's horizontally centered, it sits stacked
// directly above the (also centered) eyebrow text, unlike Lock/Reset
// Layout/Resize, which sit off to a side and were confirmed comfortable
// at 28px. Only this one handle's offset changed here; Lock, Reset
// Layout, and Resize are untouched. The larger offset remains negligible
// at the already-approved medium/large sizes.
export function WorkspaceDragHandle(props: WorkspaceDragHandleProps) {
  const instructionsId = useId();
  return (
    <>
      <button
        type="button"
        aria-label="Move workspace"
        aria-describedby={instructionsId}
        title="Move workspace"
        className={`${WORKSPACE_CONTROL_BUTTON_CLASSES} -top-10 left-1/2 -translate-x-1/2`}
        style={{ cursor: "grab" }}
        onPointerDown={props.onPointerDown}
        onPointerMove={props.onPointerMove}
        onPointerUp={props.onPointerUp}
        onPointerCancel={props.onPointerCancel}
        onKeyDown={props.onKeyDown}
      >
        <Move className={WORKSPACE_CONTROL_ICON_CLASSES} aria-hidden="true" />
      </button>
      {/* Screen-reader-only (Phase 6F5) — deliberately not a visible help panel; see docs/ARCHITECTURE.md. */}
      <span id={instructionsId} className="sr-only">
        Use arrow keys to move. Hold Shift for a larger step.
      </span>
    </>
  );
}
