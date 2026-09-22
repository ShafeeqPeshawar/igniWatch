import { describe, expect, it } from "vitest";
import {
  ANALOG_WIDGET_CONSTRAINTS,
  DEFAULT_ANALOG_WIDGET_GEOMETRY,
  DEFAULT_DIGITAL_WIDGET_GEOMETRY,
  DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL,
  DIGITAL_WIDGET_CONSTRAINTS,
  clampFraction,
  resolveEffectiveGeometry,
  resolvePixelPosition,
  resolveStoredWidgetGeometry,
  resolveStoredWorkspaceState,
  type WidgetGeometry,
  type WorkspaceBounds,
} from "./workspace-geometry";

const LARGE_BOUNDS: WorkspaceBounds = { widthPx: 1600, heightPx: 900 };

describe("clampFraction", () => {
  it("passes valid 0-1 values through unchanged", () => {
    expect(clampFraction(0)).toBe(0);
    expect(clampFraction(0.5)).toBe(0.5);
    expect(clampFraction(1)).toBe(1);
  });

  it("clamps negative and >1 values into range", () => {
    expect(clampFraction(-3)).toBe(0);
    expect(clampFraction(4)).toBe(1);
  });

  it("falls back to 0.5 (centered) for NaN and Infinity", () => {
    expect(clampFraction(NaN)).toBe(0.5);
    expect(clampFraction(Infinity)).toBe(0.5);
    expect(clampFraction(-Infinity)).toBe(0.5);
  });
});

describe("resolveEffectiveGeometry", () => {
  it("returns stored width/height unchanged when they still fit the workspace", () => {
    const stored: WidgetGeometry = { widthPx: 550, heightPx: 320, xFraction: 0.2, yFraction: 0.8 };
    const effective = resolveEffectiveGeometry(stored, LARGE_BOUNDS, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(550);
    expect(effective.heightPx).toBe(320);
  });

  it("does not shrink stored size merely because the workspace grew (stable-size behaviour)", () => {
    const stored: WidgetGeometry = { widthPx: 600, heightPx: 350, xFraction: 0.5, yFraction: 0.5 };
    const smallerBounds: WorkspaceBounds = { widthPx: 800, heightPx: 500 };
    const largerBounds: WorkspaceBounds = { widthPx: 3000, heightPx: 2000 };
    const effectiveSmall = resolveEffectiveGeometry(stored, smallerBounds, DIGITAL_WIDGET_CONSTRAINTS);
    const effectiveLarge = resolveEffectiveGeometry(stored, largerBounds, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effectiveSmall.widthPx).toBe(600);
    expect(effectiveSmall.heightPx).toBe(350);
    expect(effectiveLarge.widthPx).toBe(600);
    expect(effectiveLarge.heightPx).toBe(350);
  });

  it("clamps width/height down to fit when the workspace shrinks below the stored size", () => {
    const stored: WidgetGeometry = { widthPx: 1200, heightPx: 900, xFraction: 0.5, yFraction: 0.5 };
    const tinyBounds: WorkspaceBounds = { widthPx: 700, heightPx: 500 };
    const effective = resolveEffectiveGeometry(stored, tinyBounds, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBeLessThanOrEqual(700);
    expect(effective.heightPx).toBeLessThanOrEqual(500);
  });

  it("never resolves below the minimum dimensions, even in a workspace smaller than the minimum", () => {
    const stored: WidgetGeometry = { widthPx: 50, heightPx: 40, xFraction: 0.5, yFraction: 0.5 };
    const belowMinimumBounds: WorkspaceBounds = { widthPx: 100, heightPx: 80 };
    const effective = resolveEffectiveGeometry(stored, belowMinimumBounds, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.minWidthPx);
    expect(effective.heightPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.minHeightPx);
  });

  it("clamps an oversized stored width/height down to the current workspace bounds", () => {
    const stored: WidgetGeometry = { widthPx: 5000, heightPx: 5000, xFraction: 0.5, yFraction: 0.5 };
    const effective = resolveEffectiveGeometry(stored, LARGE_BOUNDS, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBeLessThanOrEqual(LARGE_BOUNDS.widthPx);
    expect(effective.heightPx).toBeLessThanOrEqual(LARGE_BOUNDS.heightPx);
  });

  it("clamps an oversized stored width/height to Digital's own maxWidthPx/maxHeightPx even when the workspace bounds are larger still", () => {
    const stored: WidgetGeometry = { widthPx: 5000, heightPx: 5000, xFraction: 0.5, yFraction: 0.5 };
    const hugeBounds: WorkspaceBounds = { widthPx: 4000, heightPx: 3000 };
    const effective = resolveEffectiveGeometry(stored, hugeBounds, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.maxWidthPx);
    expect(effective.heightPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.maxHeightPx);
  });

  it("clamps negative or out-of-range stored position fractions", () => {
    const stored: WidgetGeometry = { widthPx: 320, heightPx: 200, xFraction: -5, yFraction: 12 };
    const effective = resolveEffectiveGeometry(stored, LARGE_BOUNDS, DIGITAL_WIDGET_CONSTRAINTS);
    expect(effective.xFraction).toBe(0);
    expect(effective.yFraction).toBe(1);
  });

  it("forces height to equal width when lockAspectRatio is set, ignoring a mismatched stored height", () => {
    const stored: WidgetGeometry = { widthPx: 280, heightPx: 900, xFraction: 0.5, yFraction: 0.5 };
    const effective = resolveEffectiveGeometry(stored, LARGE_BOUNDS, ANALOG_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(effective.heightPx);
  });

  it("keeps a locked-aspect widget square even when the workspace itself is not square", () => {
    // heightPx (350) is deliberately above ANALOG_WIDGET_CONSTRAINTS.minHeightPx
    // (280) so this exercises "the square respects the smaller bound
    // dimension" specifically, not the separate minimum-size floor
    // already covered by the "never resolves below the minimum" test.
    const stored: WidgetGeometry = { widthPx: 400, heightPx: 400, xFraction: 0.5, yFraction: 0.5 };
    const wideBounds: WorkspaceBounds = { widthPx: 2000, heightPx: 350 };
    const effective = resolveEffectiveGeometry(stored, wideBounds, ANALOG_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(effective.heightPx);
    expect(effective.heightPx).toBeLessThanOrEqual(350);
  });

  it("clamps an aspect-locked widget smaller than Analog's minimum up to 280x280, including old pre-6F4.1 220x220-style persisted values", () => {
    const belowNewMinimum: WidgetGeometry = { widthPx: 220, heightPx: 220, xFraction: 0.5, yFraction: 0.5 };
    const effective = resolveEffectiveGeometry(belowNewMinimum, LARGE_BOUNDS, ANALOG_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(ANALOG_WIDGET_CONSTRAINTS.minWidthPx);
    expect(effective.heightPx).toBe(ANALOG_WIDGET_CONSTRAINTS.minHeightPx);
    expect(effective.widthPx).toBe(280);
  });

  it("clamps an oversized aspect-locked widget to Analog's own maxWidthPx/maxHeightPx even when the workspace bounds are larger still", () => {
    const stored: WidgetGeometry = { widthPx: 5000, heightPx: 5000, xFraction: 0.5, yFraction: 0.5 };
    const hugeBounds: WorkspaceBounds = { widthPx: 4000, heightPx: 4000 };
    const effective = resolveEffectiveGeometry(stored, hugeBounds, ANALOG_WIDGET_CONSTRAINTS);
    expect(effective.widthPx).toBe(ANALOG_WIDGET_CONSTRAINTS.maxWidthPx);
    expect(effective.heightPx).toBe(ANALOG_WIDGET_CONSTRAINTS.maxHeightPx);
  });
});

describe("resolvePixelPosition", () => {
  it("places a centered widget (0.5 fractions) at the middle of the available travel range", () => {
    const geometry: WidgetGeometry = { widthPx: 400, heightPx: 200, xFraction: 0.5, yFraction: 0.5 };
    const { xPx, yPx } = resolvePixelPosition(geometry, LARGE_BOUNDS);
    expect(xPx).toBe((LARGE_BOUNDS.widthPx - 400) / 2);
    expect(yPx).toBe((LARGE_BOUNDS.heightPx - 200) / 2);
  });

  it("places xFraction/yFraction of 0 flush at the origin and 1 flush at the far edge", () => {
    const geometry: WidgetGeometry = { widthPx: 400, heightPx: 200, xFraction: 0, yFraction: 1 };
    const { xPx, yPx } = resolvePixelPosition(geometry, LARGE_BOUNDS);
    expect(xPx).toBe(0);
    expect(yPx).toBe(LARGE_BOUNDS.heightPx - 200);
  });

  it("never produces a negative travel range when the widget is as large as (or larger than) the bounds", () => {
    const geometry: WidgetGeometry = { widthPx: 2000, heightPx: 1000, xFraction: 1, yFraction: 1 };
    const { xPx, yPx } = resolvePixelPosition(geometry, LARGE_BOUNDS);
    expect(xPx).toBe(0);
    expect(yPx).toBe(0);
  });
});

describe("resolveStoredWidgetGeometry", () => {
  const fallback = DEFAULT_DIGITAL_WIDGET_GEOMETRY;

  it("accepts a well-formed geometry unchanged (fractions already in range)", () => {
    const valid = { widthPx: 350, heightPx: 220, xFraction: 0.3, yFraction: 0.7 };
    expect(resolveStoredWidgetGeometry(valid, fallback)).toEqual(valid);
  });

  it("falls back for null, arrays, and non-object values", () => {
    expect(resolveStoredWidgetGeometry(null, fallback)).toEqual(fallback);
    expect(resolveStoredWidgetGeometry([1, 2, 3], fallback)).toEqual(fallback);
    expect(resolveStoredWidgetGeometry("not-an-object", fallback)).toEqual(fallback);
    expect(resolveStoredWidgetGeometry(42, fallback)).toEqual(fallback);
    expect(resolveStoredWidgetGeometry(undefined, fallback)).toEqual(fallback);
  });

  it("falls back when required fields are missing", () => {
    expect(resolveStoredWidgetGeometry({ widthPx: 300 }, fallback)).toEqual(fallback);
  });

  it("falls back for NaN or Infinity in any numeric field", () => {
    expect(resolveStoredWidgetGeometry({ widthPx: NaN, heightPx: 200, xFraction: 0.5, yFraction: 0.5 }, fallback)).toEqual(fallback);
    expect(
      resolveStoredWidgetGeometry({ widthPx: Infinity, heightPx: 200, xFraction: 0.5, yFraction: 0.5 }, fallback),
    ).toEqual(fallback);
  });

  it("falls back for negative or zero width/height", () => {
    expect(resolveStoredWidgetGeometry({ widthPx: -10, heightPx: 200, xFraction: 0.5, yFraction: 0.5 }, fallback)).toEqual(fallback);
    expect(resolveStoredWidgetGeometry({ widthPx: 0, heightPx: 200, xFraction: 0.5, yFraction: 0.5 }, fallback)).toEqual(fallback);
  });

  it("clamps (rather than rejects) out-of-range position fractions on an otherwise-valid geometry", () => {
    const result = resolveStoredWidgetGeometry({ widthPx: 300, heightPx: 200, xFraction: -1, yFraction: 2 }, fallback);
    expect(result.widthPx).toBe(300);
    expect(result.xFraction).toBe(0);
    expect(result.yFraction).toBe(1);
  });
});

describe("resolveStoredWorkspaceState", () => {
  const fallback = DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL;

  it("accepts a well-formed state unchanged", () => {
    const valid = { geometry: { widthPx: 300, heightPx: 200, xFraction: 0.5, yFraction: 0.5 }, locked: true };
    expect(resolveStoredWorkspaceState(valid, fallback)).toEqual(valid);
  });

  it("defaults locked to false for anything other than the literal boolean true", () => {
    const geometry = { widthPx: 300, heightPx: 200, xFraction: 0.5, yFraction: 0.5 };
    expect(resolveStoredWorkspaceState({ geometry, locked: "true" }, fallback).locked).toBe(false);
    expect(resolveStoredWorkspaceState({ geometry, locked: 1 }, fallback).locked).toBe(false);
    expect(resolveStoredWorkspaceState({ geometry }, fallback).locked).toBe(false);
  });

  it("falls back entirely for a malformed top-level value", () => {
    expect(resolveStoredWorkspaceState(null, fallback)).toEqual(fallback);
    expect(resolveStoredWorkspaceState("nonsense", fallback)).toEqual(fallback);
  });

  it("falls back to the default geometry specifically when only the geometry portion is malformed", () => {
    const result = resolveStoredWorkspaceState({ geometry: { widthPx: -1 }, locked: true }, fallback);
    expect(result.geometry).toEqual(fallback.geometry);
    expect(result.locked).toBe(true);
  });
});

describe("default geometry sanity", () => {
  it("the default Analog geometry is already square, matching its locked aspect ratio", () => {
    expect(DEFAULT_ANALOG_WIDGET_GEOMETRY.widthPx).toBe(DEFAULT_ANALOG_WIDGET_GEOMETRY.heightPx);
  });

  it("Digital and Analog default geometries are independent objects with independent values", () => {
    expect(DEFAULT_DIGITAL_WIDGET_GEOMETRY).not.toEqual(DEFAULT_ANALOG_WIDGET_GEOMETRY);
  });
});
