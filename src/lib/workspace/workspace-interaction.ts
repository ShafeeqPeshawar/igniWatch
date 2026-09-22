/**
 * Pure drag/resize gesture math for the Stopwatch Focus Workspace (Phase
 * 6F3) — composes Phase 6F2's `resolveEffectiveGeometry`/
 * `resolvePixelPosition` rather than reimplementing any clamping, exactly
 * like every other lib/ module's "build on top, don't duplicate" pattern
 * in this codebase. No React, no DOM, no Pointer Events — a gesture
 * handler passes plain pixel deltas in and gets a plain `WidgetGeometry`
 * back, so both functions stay trivially unit-testable with literal
 * numbers.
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
