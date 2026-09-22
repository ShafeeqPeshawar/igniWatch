import { describe, expect, it } from "vitest";
import { computeGeometryAfterDrag, computeGeometryAfterResize, resolveResetWorkspaceState } from "./workspace-interaction";
import {
  DIGITAL_WIDGET_CONSTRAINTS,
  ANALOG_WIDGET_CONSTRAINTS,
  DEFAULT_DIGITAL_WIDGET_GEOMETRY,
  resolvePixelPosition,
  type StopwatchWorkspaceState,
  type WidgetGeometry,
  type WorkspaceBounds,
} from "./workspace-geometry";

const bounds: WorkspaceBounds = { widthPx: 1000, heightPx: 600 };

const centeredDigital: WidgetGeometry = {
  widthPx: 500,
  heightPx: 300,
  xFraction: 0.5,
  yFraction: 0.5,
};

describe("computeGeometryAfterDrag", () => {
  it("moves the fractional anchor by the pixel delta converted through the travel range", () => {
    const next = computeGeometryAfterDrag(centeredDigital, bounds, 50, 0);

    const travelWidth = bounds.widthPx - centeredDigital.widthPx;
    const { xPx: startXPx } = resolvePixelPosition(centeredDigital, bounds);
    const expectedFraction = (startXPx + 50) / travelWidth;

    expect(next.xFraction).toBeCloseTo(expectedFraction, 10);
    expect(next.yFraction).toBe(centeredDigital.yFraction);
  });

  it("never changes width or height", () => {
    const next = computeGeometryAfterDrag(centeredDigital, bounds, 200, -80);
    expect(next.widthPx).toBe(centeredDigital.widthPx);
    expect(next.heightPx).toBe(centeredDigital.heightPx);
  });

  it("clamps the resulting fraction to [0, 1] for a delta that overshoots the travel range", () => {
    const next = computeGeometryAfterDrag(centeredDigital, bounds, 100_000, -100_000);
    expect(next.xFraction).toBe(1);
    expect(next.yFraction).toBe(0);
  });

  it("holds the fraction steady when the widget's own size already fills the travel dimension", () => {
    const fullWidth: WidgetGeometry = { ...centeredDigital, widthPx: bounds.widthPx };
    const next = computeGeometryAfterDrag(fullWidth, bounds, 999, 0);
    expect(next.xFraction).toBe(fullWidth.xFraction);
  });
});

describe("computeGeometryAfterResize", () => {
  it("grows width/height by the given delta while keeping the top-left pixel corner fixed", () => {
    const next = computeGeometryAfterResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, 40, 20);

    expect(next.widthPx).toBe(540);
    expect(next.heightPx).toBe(320);

    const startCorner = resolvePixelPosition(centeredDigital, bounds);
    const nextCorner = resolvePixelPosition(next, bounds);
    expect(nextCorner.xPx).toBeCloseTo(startCorner.xPx, 10);
    expect(nextCorner.yPx).toBeCloseTo(startCorner.yPx, 10);
  });

  it("never shrinks below the constraints' minimum size", () => {
    const next = computeGeometryAfterResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, -10_000, -10_000);
    expect(next.widthPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.minWidthPx);
    expect(next.heightPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.minHeightPx);
  });

  it("never grows past the workspace bounds", () => {
    const next = computeGeometryAfterResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, 10_000, 10_000);
    expect(next.widthPx).toBeLessThanOrEqual(bounds.widthPx);
    expect(next.heightPx).toBeLessThanOrEqual(bounds.heightPx);
  });

  it("keeps width and height equal for an aspect-locked widget after an asymmetric delta", () => {
    const squareStart: WidgetGeometry = { widthPx: 280, heightPx: 280, xFraction: 0.5, yFraction: 0.5 };
    const next = computeGeometryAfterResize(squareStart, bounds, ANALOG_WIDGET_CONSTRAINTS, 60, 5);
    expect(next.widthPx).toBe(next.heightPx);
  });

  it("holds the fraction steady when the resolved size already fills the travel dimension", () => {
    const next = computeGeometryAfterResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, 10_000, 0);
    expect(next.xFraction).toBeCloseTo(0.5, 10);
  });

  // The reason for averaging deltas on an aspect-locked widget: without
  // it, resolveEffectiveGeometry's own square-derivation reads only the
  // resulting widthPx, so a resize handle dragged purely vertically would
  // silently produce almost no resize at all on a square (Analog) widget.
  describe("aspect-locked (Analog) delta averaging", () => {
    const squareStart: WidgetGeometry = { widthPx: 300, heightPx: 300, xFraction: 0.5, yFraction: 0.5 };

    it("still grows meaningfully from a purely horizontal drag", () => {
      const next = computeGeometryAfterResize(squareStart, bounds, ANALOG_WIDGET_CONSTRAINTS, 100, 0);
      expect(next.widthPx).toBeGreaterThan(squareStart.widthPx);
      expect(next.widthPx).toBe(next.heightPx);
    });

    it("still grows meaningfully from a purely vertical drag", () => {
      const next = computeGeometryAfterResize(squareStart, bounds, ANALOG_WIDGET_CONSTRAINTS, 0, 100);
      expect(next.widthPx).toBeGreaterThan(squareStart.widthPx);
      expect(next.widthPx).toBe(next.heightPx);
    });

    it("a purely horizontal and a purely vertical drag of the same magnitude grow identically", () => {
      const horizontal = computeGeometryAfterResize(squareStart, bounds, ANALOG_WIDGET_CONSTRAINTS, 100, 0);
      const vertical = computeGeometryAfterResize(squareStart, bounds, ANALOG_WIDGET_CONSTRAINTS, 0, 100);
      expect(horizontal.widthPx).toBe(vertical.widthPx);
    });

    it("a diagonal (equal-component) drag behaves exactly as if unaveraged", () => {
      const next = computeGeometryAfterResize(squareStart, bounds, ANALOG_WIDGET_CONSTRAINTS, 80, 80);
      expect(next.widthPx).toBe(380);
    });

    it("does not affect unlocked (Digital) widgets, which still use each axis independently", () => {
      const next = computeGeometryAfterResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, 40, 20);
      expect(next.widthPx).toBe(540);
      expect(next.heightPx).toBe(320);
    });
  });
});

describe("resolveResetWorkspaceState", () => {
  it("replaces geometry with the given default", () => {
    const current: StopwatchWorkspaceState = { geometry: centeredDigital, locked: false };
    const next = resolveResetWorkspaceState(current, DEFAULT_DIGITAL_WIDGET_GEOMETRY);
    expect(next.geometry).toEqual(DEFAULT_DIGITAL_WIDGET_GEOMETRY);
  });

  it("preserves the current lock state when locked", () => {
    const current: StopwatchWorkspaceState = { geometry: centeredDigital, locked: true };
    const next = resolveResetWorkspaceState(current, DEFAULT_DIGITAL_WIDGET_GEOMETRY);
    expect(next.locked).toBe(true);
  });

  it("preserves the current lock state when unlocked", () => {
    const current: StopwatchWorkspaceState = { geometry: centeredDigital, locked: false };
    const next = resolveResetWorkspaceState(current, DEFAULT_DIGITAL_WIDGET_GEOMETRY);
    expect(next.locked).toBe(false);
  });
});
