import { describe, expect, it } from "vitest";
import {
  computeGeometryAfterDrag,
  computeGeometryAfterKeyboardMove,
  computeGeometryAfterKeyboardResize,
  computeGeometryAfterResize,
  resolveResetWorkspaceState,
  WORKSPACE_KEYBOARD_STEP_PX,
  WORKSPACE_KEYBOARD_STEP_PX_LARGE,
} from "./workspace-interaction";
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

describe("computeGeometryAfterKeyboardMove", () => {
  it("moves right/left by the normal step, converted through the travel range", () => {
    const { xPx: startXPx } = resolvePixelPosition(centeredDigital, bounds);
    const travelWidth = bounds.widthPx - centeredDigital.widthPx;

    const right = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "right", WORKSPACE_KEYBOARD_STEP_PX);
    expect(right.xFraction).toBeCloseTo((startXPx + WORKSPACE_KEYBOARD_STEP_PX) / travelWidth, 10);

    const left = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "left", WORKSPACE_KEYBOARD_STEP_PX);
    expect(left.xFraction).toBeCloseTo((startXPx - WORKSPACE_KEYBOARD_STEP_PX) / travelWidth, 10);
  });

  it("moves up/down by the normal step, converted through the travel range", () => {
    const { yPx: startYPx } = resolvePixelPosition(centeredDigital, bounds);
    const travelHeight = bounds.heightPx - centeredDigital.heightPx;

    const down = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "down", WORKSPACE_KEYBOARD_STEP_PX);
    expect(down.yFraction).toBeCloseTo((startYPx + WORKSPACE_KEYBOARD_STEP_PX) / travelHeight, 10);

    const up = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "up", WORKSPACE_KEYBOARD_STEP_PX);
    expect(up.yFraction).toBeCloseTo((startYPx - WORKSPACE_KEYBOARD_STEP_PX) / travelHeight, 10);
  });

  it("moves further with the large (Shift) step than with the normal step", () => {
    const normal = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "right", WORKSPACE_KEYBOARD_STEP_PX);
    const large = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "right", WORKSPACE_KEYBOARD_STEP_PX_LARGE);
    expect(large.xFraction).toBeGreaterThan(normal.xFraction);
  });

  it("never changes width or height", () => {
    const next = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "right", WORKSPACE_KEYBOARD_STEP_PX);
    expect(next.widthPx).toBe(centeredDigital.widthPx);
    expect(next.heightPx).toBe(centeredDigital.heightPx);
  });

  it("clamps within the workspace bounds for an oversized step — the workspace can never move outside the visible container", () => {
    const next = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "right", 100_000);
    expect(next.xFraction).toBe(1);
  });
});

describe("computeGeometryAfterKeyboardResize", () => {
  describe("Digital (unlocked) — width and height move independently", () => {
    it("right increases width only", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.widthPx).toBe(centeredDigital.widthPx + WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.heightPx).toBe(centeredDigital.heightPx);
    });

    it("left decreases width only", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "left", WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.widthPx).toBe(centeredDigital.widthPx - WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.heightPx).toBe(centeredDigital.heightPx);
    });

    it("down increases height only", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "down", WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.heightPx).toBe(centeredDigital.heightPx + WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.widthPx).toBe(centeredDigital.widthPx);
    });

    it("up decreases height only", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "up", WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.heightPx).toBe(centeredDigital.heightPx - WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.widthPx).toBe(centeredDigital.widthPx);
    });

    it("grows further with the large (Shift) step than with the normal step", () => {
      const normal = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX);
      const large = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX_LARGE);
      expect(large.widthPx).toBeGreaterThan(normal.widthPx);
    });

    it("clamps at the minimum size for an oversized decrease", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "left", 10_000);
      expect(next.widthPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.minWidthPx);
    });

    it("clamps at the maximum size for an oversized increase", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "right", 10_000);
      expect(next.widthPx).toBe(DIGITAL_WIDGET_CONSTRAINTS.maxWidthPx);
    });

    it("clamps to the workspace bounds when they are smaller than the constraints' own maximum", () => {
      const smallBounds: WorkspaceBounds = { widthPx: 700, heightPx: 500 };
      const next = computeGeometryAfterKeyboardResize(centeredDigital, smallBounds, DIGITAL_WIDGET_CONSTRAINTS, "right", 10_000);
      expect(next.widthPx).toBeLessThanOrEqual(smallBounds.widthPx);
    });

    it("remains rectangular-capable — width and height can end up unequal", () => {
      const next = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX);
      expect(next.widthPx).not.toBe(next.heightPx);
    });
  });

  describe("Analog (aspect-locked) — resolves to one scalar side length", () => {
    const squareStart: WidgetGeometry = { widthPx: 400, heightPx: 400, xFraction: 0.5, yFraction: 0.5 };
    const analogBounds: WorkspaceBounds = { widthPx: 1000, heightPx: 800 };

    it("right and down both increase the square by the full step (not half of it)", () => {
      const right = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX);
      const down = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "down", WORKSPACE_KEYBOARD_STEP_PX);
      expect(right.widthPx).toBe(squareStart.widthPx + WORKSPACE_KEYBOARD_STEP_PX);
      expect(down.widthPx).toBe(squareStart.widthPx + WORKSPACE_KEYBOARD_STEP_PX);
    });

    it("left and up both decrease the square by the full step (not half of it)", () => {
      const left = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "left", WORKSPACE_KEYBOARD_STEP_PX);
      const up = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "up", WORKSPACE_KEYBOARD_STEP_PX);
      expect(left.widthPx).toBe(squareStart.widthPx - WORKSPACE_KEYBOARD_STEP_PX);
      expect(up.widthPx).toBe(squareStart.widthPx - WORKSPACE_KEYBOARD_STEP_PX);
    });

    it("grows further with the large (Shift) step than with the normal step", () => {
      const normal = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX);
      const large = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX_LARGE);
      expect(large.widthPx).toBeGreaterThan(normal.widthPx);
    });

    it("remains perfectly square after every direction", () => {
      const directions = ["left", "right", "up", "down"] as const;
      for (const direction of directions) {
        const next = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, direction, WORKSPACE_KEYBOARD_STEP_PX);
        expect(next.widthPx).toBe(next.heightPx);
      }
    });

    it("clamps at Analog's 280px minimum for an oversized decrease", () => {
      const next = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "left", 10_000);
      expect(next.widthPx).toBe(ANALOG_WIDGET_CONSTRAINTS.minWidthPx);
      expect(next.widthPx).toBe(280);
    });

    it("clamps at Analog's 600px maximum for an oversized increase", () => {
      const next = computeGeometryAfterKeyboardResize(squareStart, analogBounds, ANALOG_WIDGET_CONSTRAINTS, "right", 10_000);
      expect(next.widthPx).toBe(ANALOG_WIDGET_CONSTRAINTS.maxWidthPx);
      expect(next.widthPx).toBe(600);
    });

    it("clamps to the workspace bounds when they are smaller than Analog's own 600px maximum", () => {
      const tinyBounds: WorkspaceBounds = { widthPx: 500, heightPx: 500 };
      const next = computeGeometryAfterKeyboardResize(squareStart, tinyBounds, ANALOG_WIDGET_CONSTRAINTS, "right", 10_000);
      expect(next.widthPx).toBe(500);
      expect(next.widthPx).toBe(next.heightPx);
    });
  });
});

describe("keyboard geometry persistence shape", () => {
  it("computeGeometryAfterKeyboardMove/Resize return the same WidgetGeometry shape the persisted workspace state already stores", () => {
    const moved = computeGeometryAfterKeyboardMove(centeredDigital, bounds, "right", WORKSPACE_KEYBOARD_STEP_PX);
    const resized = computeGeometryAfterKeyboardResize(centeredDigital, bounds, DIGITAL_WIDGET_CONSTRAINTS, "right", WORKSPACE_KEYBOARD_STEP_PX);
    for (const geometry of [moved, resized]) {
      expect(Object.keys(geometry).sort()).toEqual(["heightPx", "widthPx", "xFraction", "yFraction"]);
    }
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
