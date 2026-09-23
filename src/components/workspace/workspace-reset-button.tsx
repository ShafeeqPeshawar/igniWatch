"use client";

import { RotateCcw } from "lucide-react";
import { WORKSPACE_CONTROL_BUTTON_CLASSES, WORKSPACE_CONTROL_ICON_CLASSES } from "./workspace-control-button-classes";

type WorkspaceResetButtonProps = {
  onReset: () => void;
};

// Resets position/size only — never elapsed time, laps, or lock state
// (see resolveResetWorkspaceState in lib/workspace/workspace-interaction.ts).
// Stays available even while locked, since it's a discrete action rather
// than a drag/resize gesture. The accessible name says "Reset layout"
// (never bare "Reset") so it can never be confused with the Stopwatch's
// own Reset control in the capsule below it.
//
// `-bottom-7 -left-7` (28px, up from 6F3.1's -4/16px — Phase 6F3.6): see
// WorkspaceDragHandle's comment — human review found the original offset
// crowded the Stopwatch controls capsule at the workspace's minimum
// resized size.
export function WorkspaceResetButton({ onReset }: WorkspaceResetButtonProps) {
  return (
    <button
      type="button"
      aria-label="Reset workspace layout"
      title="Reset workspace layout"
      onClick={onReset}
      className={`${WORKSPACE_CONTROL_BUTTON_CLASSES} -bottom-7 -left-7`}
    >
      <RotateCcw className={WORKSPACE_CONTROL_ICON_CLASSES} aria-hidden="true" />
    </button>
  );
}
