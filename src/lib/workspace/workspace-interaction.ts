/**
 * Pure drag/resize gesture math for the Stopwatch Focus Workspace (Phase
 * 6F3) — composes Phase 6F2's `resolveEffectiveGeometry`/
 * `resolvePixelPosition` rather than reimplementing any clamping, exactly
 * like every other lib/ module's "build on top, don't duplicate" pattern
 * in this codebase. No React, no DOM, no Pointer Events — a gesture
 * handler passes plain pixel deltas in and gets a plain `WidgetGeometry`
 * back, so both functions stay trivially unit-testable with literal
 * numbers. `computeGeometryAfterKeyboardMove`/`computeGeometryAfterKeyboardResize`
 * (Phase 6F5) reuse `computeGeometryAfterDrag`/`computeGeometryAfterResize`
 * themselves rather than duplicating their math — see their own doc
 * comments below.
 */

import {
  resolveEffectiveGeometry,
  resolvePixelPosition,
  clampFraction,
  type StopwatchWorkspaceState,
  type WidgetConstraints,
  type WidgetGeometry,
  type WorkspaceBounds,
} from "./workspace-geometry";

/**
 * Applies a pure position delta (in pixels, accumulated from a drag
 * gesture's start point) to a geometry that was captured at gesture
 * start. Width/height never change — only the fractional anchor moves.
 * The delta is converted to/from pixel space using the *start* geometry's
 * own travel range, so a single gesture behaves predictably even though
 * the fraction's meaning is relative, not absolute.
 */
export function computeGeometryAfterDrag(
  startGeometry: WidgetGeometry,
  bounds: WorkspaceBounds,
  deltaXPx: number,
  deltaYPx: number,
): WidgetGeometry {
  const travelWidth = Math.max(0, bounds.widthPx - startGeometry.widthPx);
  const travelHeight = Math.max(0, bounds.heightPx - startGeometry.heightPx);
  const { xPx, yPx } = resolvePixelPosition(startGeometry, bounds);

  return {
    ...startGeometry,
    xFraction: travelWidth === 0 ? startGeometry.xFraction : clampFraction((xPx + deltaXPx) / travelWidth),
    yFraction: travelHeight === 0 ? startGeometry.yFraction : clampFraction((yPx + deltaYPx) / travelHeight),
  };
}

/**
 * Applies a pure size delta (in pixels, from a bottom-right resize
 * handle) to a geometry captured at gesture start, re-clamping through
 * `resolveEffectiveGeometry` so min/max/aspect-lock constraints are never
 * duplicated here. Growing/shrinking from the bottom-right conventionally
 * keeps the *top-left* corner visually fixed, so this recomputes the
 * fractional anchor from the unchanged top-left pixel position rather
 * than leaving the stored fraction untouched — otherwise the widget would
 * visibly drift as its travel range shrinks or grows with its own size.
 *
 * Aspect-locked widgets (Analog, Phase 6F4) have only one true degree of
 * freedom — "how much bigger/smaller" — so the horizontal and vertical
 * pointer deltas are averaged into one combined delta before either
 * dimension is computed. Without this, `resolveEffectiveGeometry`'s own
 * square-derivation (which reads only the resulting `widthPx`, by
 * design — see its own doc comment) would silently ignore the vertical
 * component of a diagonal drag entirely, so a mostly-vertical drag on the
 * resize handle would barely resize a square widget at all. A purely
 * diagonal 45° drag is unaffected either way (both deltas are already
 * equal, so averaging them is a no-op). Unlocked widgets (Digital) never
 * take this branch — `constraints.lockAspectRatio` is unset for them —
 * so this is purely additive and changes nothing about Digital's
 * approved resize feel.
 */
export function computeGeometryAfterResize(
  startGeometry: WidgetGeometry,
  bounds: WorkspaceBounds,
  constraints: WidgetConstraints,
  deltaWidthPx: number,
  deltaHeightPx: number,
): WidgetGeometry {
  const { xPx, yPx } = resolvePixelPosition(startGeometry, bounds);

  const combinedDelta = constraints.lockAspectRatio ? (deltaWidthPx + deltaHeightPx) / 2 : null;

  const grown: WidgetGeometry = {
    ...startGeometry,
    widthPx: startGeometry.widthPx + (combinedDelta ?? deltaWidthPx),
    heightPx: startGeometry.heightPx + (combinedDelta ?? deltaHeightPx),
  };

  const resolved = resolveEffectiveGeometry(grown, bounds, constraints);

  const newTravelWidth = Math.max(0, bounds.widthPx - resolved.widthPx);
  const newTravelHeight = Math.max(0, bounds.heightPx - resolved.heightPx);

  return {
    ...resolved,
    xFraction: newTravelWidth === 0 ? resolved.xFraction : clampFraction(xPx / newTravelWidth),
    yFraction: newTravelHeight === 0 ? resolved.yFraction : clampFraction(yPx / newTravelHeight),
  };
}

/**
 * "Reset Layout" restores the geometry to its technical default while
 * deliberately leaving `locked` untouched — a user who locked the
 * workspace to stop accidental nudges almost certainly wants it to *stay*
 * locked after asking for a clean layout, not to be silently unlocked by
 * an unrelated action. Extracted as its own pure function (rather than an
 * inline object spread at the call site) specifically so this one-way
 * decision — geometry resets, lock does not — is unit-tested and
 * documented in exactly one place.
 */
export function resolveResetWorkspaceState(
  current: StopwatchWorkspaceState,
  defaultGeometry: WidgetGeometry,
): StopwatchWorkspaceState {
  return { geometry: defaultGeometry, locked: current.locked };
}

/**
 * Keyboard Move/Resize (Phase 6F5) — discrete pixel steps, not a live
 * gesture, so there is no RAF/pointer machinery here at all: each
 * keypress is its own one-shot "gesture" of exactly `stepPx`, computed
 * and committed immediately by the caller. Deliberately reuses
 * `computeGeometryAfterDrag`/`computeGeometryAfterResize` rather than
 * duplicating their clamping — a keyboard step is just a drag/resize
 * gesture whose start-to-end delta happens to be a fixed pixel amount
 * instead of wherever the pointer travelled.
 */
export type WorkspaceKeyboardDirection = "left" | "right" | "up" | "down";

export const WORKSPACE_KEYBOARD_STEP_PX = 10;
export const WORKSPACE_KEYBOARD_STEP_PX_LARGE = 50;

/** Move never touches width/height — only the direction changes which axis the step applies to, and its sign. */
export function computeGeometryAfterKeyboardMove(
  startGeometry: WidgetGeometry,
  bounds: WorkspaceBounds,
  direction: WorkspaceKeyboardDirection,
  stepPx: number,
): WidgetGeometry {
  const deltaXPx = direction === "left" ? -stepPx : direction === "right" ? stepPx : 0;
  const deltaYPx = direction === "up" ? -stepPx : direction === "down" ? stepPx : 0;
  return computeGeometryAfterDrag(startGeometry, bounds, deltaXPx, deltaYPx);
}

/**
 * Resize direction convention: left/up decrease, right/down increase.
 * For an unlocked (Digital) widget this maps directly onto independent
 * width/height deltas — left/right move only width, up/down move only
 * height — exactly like `computeGeometryAfterResize`'s existing pointer
 * behaviour. For an aspect-locked (Analog) widget there is only one true
 * degree of freedom, so the *same* signed step is passed for both
 * width and height rather than just one axis: `computeGeometryAfterResize`
 * already averages its two delta arguments when `lockAspectRatio` is
 * set, and averaging `stepPx` with itself yields `stepPx` — the whole
 * requested step is applied to the square's one side length, not half
 * of it (which is what passing a single-axis delta through the same
 * averaging would have produced).
 */
export function computeGeometryAfterKeyboardResize(
  startGeometry: WidgetGeometry,
  bounds: WorkspaceBounds,
  constraints: WidgetConstraints,
  direction: WorkspaceKeyboardDirection,
  stepPx: number,
): WidgetGeometry {
  const sign = direction === "left" || direction === "up" ? -1 : 1;
  const signedStep = sign * stepPx;

  if (constraints.lockAspectRatio) {
    return computeGeometryAfterResize(startGeometry, bounds, constraints, signedStep, signedStep);
  }

  const isHorizontal = direction === "left" || direction === "right";
  const deltaWidthPx = isHorizontal ? signedStep : 0;
  const deltaHeightPx = isHorizontal ? 0 : signedStep;
  return computeGeometryAfterResize(startGeometry, bounds, constraints, deltaWidthPx, deltaHeightPx);
}
