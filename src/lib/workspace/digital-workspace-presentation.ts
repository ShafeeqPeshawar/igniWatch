/**
 * Pure, continuous presentation calculation for the Digital Focus
 * Workspace — no React, no DOM, framework-independent like every other
 * lib/workspace module. Resizing the workspace widget must visibly,
 * *smoothly* resize the elapsed-time digits as the pointer moves.
 *
 * History: Phase 6F3.2 drove every presentation value (digits, controls,
 * spacing) from four discrete tiers; 6F3.3 replaced that with continuous
 * piecewise-linear interpolation after human testing found the tiers
 * visibly stepped; 6F3.4 moved live delivery off React `setState` onto
 * direct DOM `style.setProperty` writes after human testing found
 * resizing a *running* Stopwatch caused brief periodic freezes. Human
 * testing of 6F3.4 then found the freeze *still* occurred, specifically
 * during resize (never during move, which changes none of this).
 *
 * **Phase 6F3.5 diagnosis:** 6F3.4 still wrote nine layout-affecting CSS
 * custom properties on every `pointermove` during resize — digit
 * font-size (text remeasurement, on the single highest-churn text node
 * in the whole app, since it's also changing content every ~16ms from
 * the stopwatch's own tick), plus six properties spanning the primary
 * and two secondary buttons' height/min-width/padding/font-size, which
 * — as three flex siblings inside one capsule — forced a flex-layout
 * renegotiation of the whole controls row on every event, on top of the
 * digit remeasurement. That combination, not general React overhead
 * (already eliminated in 6F3.4), was the remaining contention with the
 * concurrent RAF-driven timing tick.
 *
 * **Fix:** the controls capsule no longer scales with the workspace at
 * all — Lap/Start-Pause-Resume/Reset stay one fixed, professional size
 * throughout the entire resize range (the caller uses `StopwatchControls`'
 * own pre-existing `size="focus"` fixed sizing, unchanged since before
 * Phase 6F3 ever existed). The product reasoning: resizing a stopwatch
 * is about making the *time* easier to read, not about making buttons
 * bigger — per explicit human review, control scaling was retained
 * only because an earlier phase introduced it, not because it added
 * real value, and removing it eliminates the most expensive part of the
 * live write path. The eyebrow's gap is likewise fixed (a plain `mb-2`
 * class in `stopwatch-app.tsx`) rather than continuously interpolated —
 * it's a single, cheap property, but there is no product reason for it
 * to move at all once it's already "visually secondary" per policy.
 * `resolveDigitalWorkspacePresentation` now returns exactly two
 * continuously-interpolated values: `digitFontSizePx` (the dominant,
 * highest-value live response) and `controlsGapPx` (the one piece of
 * spacing feedback worth keeping, so the composition doesn't look
 * cramped at the smallest sizes or oddly empty at the largest) — down
 * from nine, matching the task's own suggested "a very small set such
 * as digit-size + gap" shape.
 */

import { DEFAULT_DIGITAL_WIDGET_GEOMETRY, DIGITAL_WIDGET_CONSTRAINTS } from "./workspace-geometry";

export type DigitalWorkspacePresentation = {
  digitFontSizePx: number;
  controlsGapPx: number;
};

type Calibration = { min: number; default: number; max: number };

// Reference geometry: the same min/default/max the Digital workspace
// itself is constrained to (workspace-geometry.ts), so 0%/50%/100%
// "progress" below line up exactly with the smallest resizable size,
// the geometry a fresh workspace starts at, and the largest resizable
// size. `?? ` fallbacks only guard TypeScript's optional
// `maxWidthPx`/`maxHeightPx` fields — Digital's own constraints always
// set them (see DIGITAL_WIDGET_CONSTRAINTS) — and are never expected to
// be exercised.
const MIN_WIDTH_PX = DIGITAL_WIDGET_CONSTRAINTS.minWidthPx;
const MIN_HEIGHT_PX = DIGITAL_WIDGET_CONSTRAINTS.minHeightPx;
const DEFAULT_WIDTH_PX = DEFAULT_DIGITAL_WIDGET_GEOMETRY.widthPx;
const DEFAULT_HEIGHT_PX = DEFAULT_DIGITAL_WIDGET_GEOMETRY.heightPx;
const MAX_WIDTH_PX = DIGITAL_WIDGET_CONSTRAINTS.maxWidthPx ?? DEFAULT_WIDTH_PX * 2;
const MAX_HEIGHT_PX = DIGITAL_WIDGET_CONSTRAINTS.maxHeightPx ?? DEFAULT_HEIGHT_PX * 2;

// Calibration points reuse 6F3.2/6F3.3's own values exactly — the
// instrument's digit size and controls gap at the Digital workspace's
// min/default/max geometry are unchanged from before; only which
// properties remain continuously live changed in 6F3.5.
const DIGIT_FONT_SIZE: Calibration = { min: 48, default: 80, max: 176 };
const CONTROLS_GAP: Calibration = { min: 16, default: 32, max: 48 };

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * 0 at `min`, 0.5 at `mid`, 1 at `max` — piecewise linear so growth from
 * `min` to `mid` and from `mid` to `max` can have different (but each
 * individually constant, so still perfectly smooth) rates, letting every
 * output calibration below pass through its exact "default" value at
 * exactly the Digital workspace's own default geometry. Degenerates
 * safely to a plain 0/1 clamp if the calibration collapses (mid at or
 * past an edge), which cannot happen for the fixed geometry constants
 * above but keeps the function total for any input.
 */
function piecewiseProgress(value: number, min: number, mid: number, max: number): number {
  if (value <= min) return 0;
  if (value >= max) return 1;
  if (mid <= min || mid >= max) return 0.5;
  if (value <= mid) return (0.5 * (value - min)) / (mid - min);
  return 0.5 + (0.5 * (value - mid)) / (max - mid);
}

function piecewiseValue(t: number, calibration: Calibration): number {
  const clampedT = clampNumber(t, 0, 1);
  if (clampedT <= 0.5) {
    return calibration.min + (calibration.default - calibration.min) * (clampedT / 0.5);
  }
  return calibration.default + (calibration.max - calibration.default) * ((clampedT - 0.5) / 0.5);
}

/**
 * The single entry point: given the Digital workspace's *effective*
 * (already-clamped) pixel size, returns the two continuously-
 * interpolated presentation values the instrument needs. Width and
 * height are each turned into their own 0-1 progress independently, and
 * the smaller (more conservative) of the two drives the output — a
 * workspace resized wide-but-short, or tall-but-narrow, is never
 * presented larger than its constrained dimension actually supports.
 */
export function resolveDigitalWorkspacePresentation(widthPx: number, heightPx: number): DigitalWorkspacePresentation {
  const widthProgress = piecewiseProgress(widthPx, MIN_WIDTH_PX, DEFAULT_WIDTH_PX, MAX_WIDTH_PX);
  const heightProgress = piecewiseProgress(heightPx, MIN_HEIGHT_PX, DEFAULT_HEIGHT_PX, MAX_HEIGHT_PX);
  const t = Math.min(widthProgress, heightProgress);

  return {
    digitFontSizePx: piecewiseValue(t, DIGIT_FONT_SIZE),
    controlsGapPx: piecewiseValue(t, CONTROLS_GAP),
  };
}

/**
 * The names of the CSS custom properties the Digital Focus Workspace's
 * instrument reads (via `var(--name, fallback)`) — exported so the one
 * live-DOM consumer (`WorkspaceWidget`) and the one React-rendered
 * consumer (`stopwatch-app.tsx`) can't drift apart.
 */
export const DIGITAL_WORKSPACE_CSS_VARIABLES = {
  digitFontSize: "--digital-digit-font-size",
  controlsGap: "--digital-controls-gap",
} as const;

/**
 * `resolveDigitalWorkspacePresentation`'s output, reshaped into a plain
 * `{ "--custom-property-name": "123px" }` map — the *only* authoritative
 * calculation remains `resolveDigitalWorkspacePresentation` above; this
 * is purely a naming/formatting adapter around it, called from two
 * places that must agree on both the math and the property names: once
 * per normal React render (`WorkspaceWidget` merges this into its root
 * element's `style`, so the values are already correct/hydration-safe
 * before any gesture ever starts) and imperatively on every (RAF-
 * coalesced) live gesture frame (applied directly via
 * `element.style.setProperty`, deliberately bypassing React — see
 * `WorkspaceWidget`'s module comment for why). Still pure — no DOM, no
 * React — the actual DOM write happens in the caller, not here.
 */
export function resolveDigitalWorkspacePresentationVariables(widthPx: number, heightPx: number): Record<string, string> {
  const presentation = resolveDigitalWorkspacePresentation(widthPx, heightPx);
  const vars = DIGITAL_WORKSPACE_CSS_VARIABLES;
  return {
    [vars.digitFontSize]: `${presentation.digitFontSizePx}px`,
    [vars.controlsGap]: `${presentation.controlsGapPx}px`,
  };
}
