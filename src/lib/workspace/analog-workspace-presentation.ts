/**
 * Presentation delivery for the Analog Focus Workspace (Phase 6F4) —
 * no React, no DOM, framework-independent like every other lib/workspace
 * module. Unlike Digital's `digital-workspace-presentation.ts`, this file
 * has no interpolation math of its own to do: because
 * `ANALOG_WIDGET_CONSTRAINTS.lockAspectRatio` forces the stored/effective
 * geometry's `widthPx`/`heightPx` to already *be* equal (see
 * `workspace-geometry.ts`), that single number already *is* the
 * instrument's intended pixel size — there is no separate calibration
 * step the way Digital's digit font size needed one. The dial's own SVG
 * (`PrecisionAnalogStopwatch`/`MinimalAnalogStopwatch`/
 * `ClassicAnalogStopwatch`) already renders at `viewBox="0 0 200 200"`
 * with `h-full w-full`, so it scales to whatever pixel size its
 * container is given with zero internal recalculation — this file only
 * ever needs to size that *container*, never touch face geometry.
 *
 * This still exists as its own small module — rather than inlining the
 * one-line mapping at each call site — for the same reason Digital has
 * one: a single authoritative place naming the CSS custom property, so
 * the live-DOM consumer (`WorkspaceWidget`) and the React-rendered
 * consumer (`stopwatch-app.tsx`/`stopwatch-display.tsx`) can't drift
 * apart, and so a future refinement (e.g. if human review asks for the
 * dial to respond less linearly than 1:1) has one place to change.
 */

export const ANALOG_WORKSPACE_CSS_VARIABLES = {
  dialSize: "--analog-dial-size",
} as const;

/**
 * `Math.min` (not a bare `widthPx`) is a defensive choice, not a
 * meaningful calculation: by construction, an aspect-locked geometry's
 * `widthPx` and `heightPx` are always already equal by the time this is
 * called (`resolveEffectiveGeometry`/`computeGeometryAfterResize` both
 * guarantee it), so this never actually picks a different value than
 * `widthPx` alone would — it only guards against ever handing a larger-
 * than-either-dimension size to the dial if some future caller ever
 * passes a non-square pair.
 */
export function resolveAnalogWorkspacePresentationVariables(widthPx: number, heightPx: number): Record<string, string> {
  const dialSizePx = Math.min(widthPx, heightPx);
  return {
    [ANALOG_WORKSPACE_CSS_VARIABLES.dialSize]: `${dialSizePx}px`,
  };
}
