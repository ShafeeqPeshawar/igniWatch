import { describe, expect, it } from "vitest";
import { resolveReorderIndex, resolveReorderRowShift, resolveReorderSlot, type RowBox } from "./reorder-target";

// Three 100px rows: 0-100, 100-200, 200-300 (midpoints 50, 150, 250).
const ROWS: RowBox[] = [
  { top: 0, bottom: 100 },
  { top: 100, bottom: 200 },
  { top: 200, bottom: 300 },
];

describe("resolveReorderIndex", () => {
  it("stays put until the dragged row passes a neighbour's midpoint", () => {
    // Dragging the last row (centre 250) up.
    expect(resolveReorderIndex(ROWS, 2, 250)).toBe(2);
    expect(resolveReorderIndex(ROWS, 2, 151)).toBe(2);
    expect(resolveReorderIndex(ROWS, 2, 149)).toBe(1);
    expect(resolveReorderIndex(ROWS, 2, 49)).toBe(0);
  });

  it("moves down past rows below", () => {
    expect(resolveReorderIndex(ROWS, 0, 50)).toBe(0);
    expect(resolveReorderIndex(ROWS, 0, 151)).toBe(1);
    expect(resolveReorderIndex(ROWS, 0, 251)).toBe(2);
  });

  it("clamps naturally beyond the ends", () => {
    expect(resolveReorderIndex(ROWS, 1, -500)).toBe(0);
    expect(resolveReorderIndex(ROWS, 1, 5000)).toBe(2);
  });
});

describe("resolveReorderRowShift", () => {
  it("moving the last row to the top pushes the others down by its height", () => {
    expect([0, 1, 2].map((i) => resolveReorderRowShift(ROWS, i, 2, 0))).toEqual([100, 100, 0]);
  });
  it("moving the first row to the bottom pulls the others up", () => {
    expect([0, 1, 2].map((i) => resolveReorderRowShift(ROWS, i, 0, 2))).toEqual([0, -100, -100]);
  });
  it("only rows between the old and new positions move", () => {
    expect([0, 1, 2].map((i) => resolveReorderRowShift(ROWS, i, 2, 1))).toEqual([0, 100, 0]);
    expect([0, 1, 2].map((i) => resolveReorderRowShift(ROWS, i, 1, 1))).toEqual([0, 0, 0]);
  });
  it("uses the dragged row's own height", () => {
    const uneven: RowBox[] = [{ top: 0, bottom: 80 }, { top: 80, bottom: 200 }];
    expect(resolveReorderRowShift(uneven, 0, 1, 0)).toBe(120);
  });
});

describe("resolveReorderSlot", () => {
  it("is null when the order would not change", () => {
    expect(resolveReorderSlot(ROWS, 1, 1)).toBeNull();
  });
  it("a drop at the top takes the first row's place", () => {
    expect(resolveReorderSlot(ROWS, 2, 0)).toEqual({ top: 0, bottom: 100 });
  });
  it("a drop at the bottom ends at the last row's bottom", () => {
    expect(resolveReorderSlot(ROWS, 0, 2)).toEqual({ top: 200, bottom: 300 });
  });
  it("a drop in the middle", () => {
    expect(resolveReorderSlot(ROWS, 0, 1)).toEqual({ top: 100, bottom: 200 });
    expect(resolveReorderSlot(ROWS, 2, 1)).toEqual({ top: 100, bottom: 200 });
  });
  it("keeps the dragged row's height for uneven rows", () => {
    const uneven: RowBox[] = [{ top: 0, bottom: 80 }, { top: 80, bottom: 200 }];
    expect(resolveReorderSlot(uneven, 1, 0)).toEqual({ top: 0, bottom: 120 });
    expect(resolveReorderSlot(uneven, 0, 1)).toEqual({ top: 120, bottom: 200 });
  });
});
