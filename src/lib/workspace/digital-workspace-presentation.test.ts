import { describe, expect, it } from "vitest";
import {
  DIGITAL_WORKSPACE_CSS_VARIABLES,
  resolveDigitalWorkspacePresentation,
  resolveDigitalWorkspacePresentationVariables,
} from "./digital-workspace-presentation";
import { DEFAULT_DIGITAL_WIDGET_GEOMETRY, DIGITAL_WIDGET_CONSTRAINTS } from "./workspace-geometry";

const MIN_WIDTH = DIGITAL_WIDGET_CONSTRAINTS.minWidthPx;
const MIN_HEIGHT = DIGITAL_WIDGET_CONSTRAINTS.minHeightPx;
const MAX_WIDTH = DIGITAL_WIDGET_CONSTRAINTS.maxWidthPx!;
const MAX_HEIGHT = DIGITAL_WIDGET_CONSTRAINTS.maxHeightPx!;
const DEFAULT_WIDTH = DEFAULT_DIGITAL_WIDGET_GEOMETRY.widthPx;
const DEFAULT_HEIGHT = DEFAULT_DIGITAL_WIDGET_GEOMETRY.heightPx;

describe("resolveDigitalWorkspacePresentation", () => {
  it("produces the minimum presentation at the minimum geometry", () => {
    const presentation = resolveDigitalWorkspacePresentation(MIN_WIDTH, MIN_HEIGHT);
    expect(presentation.digitFontSizePx).toBe(48);
    expect(presentation.controlsGapPx).toBe(16);
  });

  it("produces the intended default presentation at the default geometry", () => {
    const presentation = resolveDigitalWorkspacePresentation(DEFAULT_WIDTH, DEFAULT_HEIGHT);
    expect(presentation.digitFontSizePx).toBe(80);
    expect(presentation.controlsGapPx).toBe(32);
  });

  it("produces the maximum/capped presentation at the maximum geometry", () => {
    const presentation = resolveDigitalWorkspacePresentation(MAX_WIDTH, MAX_HEIGHT);
    expect(presentation.digitFontSizePx).toBe(176);
    expect(presentation.controlsGapPx).toBe(48);
  });

  it("produces the maximum/capped presentation for any input beyond the maximum geometry", () => {
    const presentation = resolveDigitalWorkspacePresentation(10_000, 10_000);
    expect(presentation.digitFontSizePx).toBe(176);
  });

  it("produces an intermediate digit size for geometry between default and max", () => {
    const midpointWidth = (DEFAULT_WIDTH + MAX_WIDTH) / 2;
    const midpointHeight = (DEFAULT_HEIGHT + MAX_HEIGHT) / 2;
    const presentation = resolveDigitalWorkspacePresentation(midpointWidth, midpointHeight);
    expect(presentation.digitFontSizePx).toBeGreaterThan(80);
    expect(presentation.digitFontSizePx).toBeLessThan(176);
  });

  it("produces an intermediate digit size for geometry between min and default", () => {
    const midpointWidth = (MIN_WIDTH + DEFAULT_WIDTH) / 2;
    const midpointHeight = (MIN_HEIGHT + DEFAULT_HEIGHT) / 2;
    const presentation = resolveDigitalWorkspacePresentation(midpointWidth, midpointHeight);
    expect(presentation.digitFontSizePx).toBeGreaterThan(48);
    expect(presentation.digitFontSizePx).toBeLessThan(80);
  });

  // The actual reported defect: 6F3.2's tiers jumped hard at 500/680/900px
  // width thresholds. Two geometries a couple of pixels apart, straddling
  // where a tier boundary used to sit, must now produce nearly identical
  // presentation — never a large jump.
  it("produces nearly identical presentation for geometries a few pixels apart (no jump around the old tier boundaries)", () => {
    const boundaries = [500, 680, 900];
    for (const boundary of boundaries) {
      const justBelow = resolveDigitalWorkspacePresentation(boundary - 1, 400);
      const justAbove = resolveDigitalWorkspacePresentation(boundary + 1, 400);
      expect(Math.abs(justAbove.digitFontSizePx - justBelow.digitFontSizePx)).toBeLessThan(1);
    }
  });

  it("constrains growth by height when width grows alone (wide-but-short never produces the maximum presentation)", () => {
    const presentation = resolveDigitalWorkspacePresentation(MAX_WIDTH, MIN_HEIGHT);
    expect(presentation.digitFontSizePx).toBe(48);
  });

  it("constrains growth by width when height grows alone (tall-but-narrow never produces the maximum presentation)", () => {
    const presentation = resolveDigitalWorkspacePresentation(MIN_WIDTH, MAX_HEIGHT);
    expect(presentation.digitFontSizePx).toBe(48);
  });

  it("clamps below-minimum input to the minimum presentation safely", () => {
    const presentation = resolveDigitalWorkspacePresentation(0, -100);
    expect(presentation.digitFontSizePx).toBe(48);
    expect(Number.isFinite(presentation.digitFontSizePx)).toBe(true);
  });

  it("clamps above-maximum input to the maximum presentation safely", () => {
    const presentation = resolveDigitalWorkspacePresentation(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER);
    expect(presentation.digitFontSizePx).toBe(176);
    expect(Number.isFinite(presentation.digitFontSizePx)).toBe(true);
  });

  it("is deterministic for the same inputs", () => {
    const a = resolveDigitalWorkspacePresentation(700, 350);
    const b = resolveDigitalWorkspacePresentation(700, 350);
    expect(a).toEqual(b);
  });

  it("grows monotonically across a representative sequence of geometries", () => {
    const widths = [360, 460, 560, 700, 850, 1000];
    const sizes = widths.map((widthPx) => resolveDigitalWorkspacePresentation(widthPx, 480).digitFontSizePx);
    for (let i = 1; i < sizes.length; i += 1) {
      expect(sizes[i]).toBeGreaterThanOrEqual(sizes[i - 1]);
    }
  });

  it("never produces NaN or Infinity for any finite input", () => {
    const samples: Array<[number, number]> = [
      [0, 0],
      [-500, -500],
      [MIN_WIDTH, MIN_HEIGHT],
      [DEFAULT_WIDTH, DEFAULT_HEIGHT],
      [MAX_WIDTH, MAX_HEIGHT],
      [50_000, 50_000],
    ];
    for (const [widthPx, heightPx] of samples) {
      const presentation = resolveDigitalWorkspacePresentation(widthPx, heightPx);
      for (const value of [presentation.digitFontSizePx, presentation.controlsGapPx]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    }
  });
});

describe("resolveDigitalWorkspacePresentationVariables", () => {
  it("formats every value from resolveDigitalWorkspacePresentation as a px-suffixed CSS custom property", () => {
    const presentation = resolveDigitalWorkspacePresentation(DEFAULT_WIDTH, DEFAULT_HEIGHT);
    const vars = resolveDigitalWorkspacePresentationVariables(DEFAULT_WIDTH, DEFAULT_HEIGHT);

    expect(vars[DIGITAL_WORKSPACE_CSS_VARIABLES.digitFontSize]).toBe(`${presentation.digitFontSizePx}px`);
    expect(vars[DIGITAL_WORKSPACE_CSS_VARIABLES.controlsGap]).toBe(`${presentation.controlsGapPx}px`);
  });

  it("produces exactly the two documented custom property keys, no more and no fewer", () => {
    const vars = resolveDigitalWorkspacePresentationVariables(DEFAULT_WIDTH, DEFAULT_HEIGHT);
    expect(Object.keys(vars).sort()).toEqual(Object.values(DIGITAL_WORKSPACE_CSS_VARIABLES).sort());
  });

  it("stays consistent with resolveDigitalWorkspacePresentation at the minimum and maximum geometry", () => {
    const minVars = resolveDigitalWorkspacePresentationVariables(MIN_WIDTH, MIN_HEIGHT);
    expect(minVars[DIGITAL_WORKSPACE_CSS_VARIABLES.digitFontSize]).toBe("48px");

    const maxVars = resolveDigitalWorkspacePresentationVariables(MAX_WIDTH, MAX_HEIGHT);
    expect(maxVars[DIGITAL_WORKSPACE_CSS_VARIABLES.digitFontSize]).toBe("176px");
  });
});
