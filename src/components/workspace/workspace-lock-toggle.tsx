"use client";

import { Lock, LockOpen } from "lucide-react";
import { WORKSPACE_CONTROL_BUTTON_CLASSES, WORKSPACE_CONTROL_ICON_CLASSES } from "./workspace-control-button-classes";

type WorkspaceLockToggleProps = {
  locked: boolean;
  onToggle: () => void;
};

// The one workspace-manipulation control that stays reachable even while
// locked — otherwise a locked workspace could never be unlocked again.
// Fully keyboard-operable (a plain button, not a pointer-gesture handle).
//
// `-top-7 -right-7` (28px, up from 6F3.1's -4/16px — Phase 6F3.6): see
// WorkspaceDragHandle's comment — human review found the original offset
// sat too close to the header/content zone at the workspace's minimum
// resized size.
export function WorkspaceLockToggle({ locked, onToggle }: WorkspaceLockToggleProps) {
  return (
    <button
      type="button"
      aria-pressed={locked}
      aria-label={locked ? "Unlock workspace" : "Lock workspace"}
      title={locked ? "Unlock workspace" : "Lock workspace"}
      onClick={onToggle}
      className={`${WORKSPACE_CONTROL_BUTTON_CLASSES} -top-7 -right-7`}
    >
      {locked ? (
        <Lock className={WORKSPACE_CONTROL_ICON_CLASSES} aria-hidden="true" />
      ) : (
        <LockOpen className={WORKSPACE_CONTROL_ICON_CLASSES} aria-hidden="true" />
      )}
    </button>
  );
}
