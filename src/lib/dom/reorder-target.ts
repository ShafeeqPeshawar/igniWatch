/**
 * Pure geometry for drag-and-drop list reordering. No DOM access: callers
 * pass row boxes they measured when the drag started, all in the same
 * coordinates (for example, relative to the list's top).
 */

export type RowBox = { top: number; bottom: number };

/**
 * Where the dragged row would land: its index in the reordered list.
 * `rows` are the list's rows in order (including the dragged one, at
 * `fromIndex`); `draggedCenter` is the dragged row's current vertical
 * centre. The answer is how many of the *other* rows have their midpoint
 * above that centre, so a row moves past a neighbour once it is dragged
 * more than halfway across it.
 */
export function resolveReorderIndex(rows: readonly RowBox[], fromIndex: number, draggedCenter: number): number {
  let index = 0;
  rows.forEach((row, i) => {
    if (i !== fromIndex && (row.top + row.bottom) / 2 < draggedCenter) index += 1;
  });
  return index;
}

/**
 * How far row `index` slides to open a gap for the dragged row while it
 * hovers at `toIndex`: rows between the old and new positions move by
 * the dragged row's height (up when it moves down the list, down when it
 * moves up). The dragged row itself and rows outside that range stay.
 */
export function resolveReorderRowShift(rows: readonly RowBox[], index: number, fromIndex: number, toIndex: number): number {
  const dragged = rows[fromIndex];
  if (!dragged || index === fromIndex) return 0;
  const height = dragged.bottom - dragged.top;
  if (fromIndex < toIndex && index > fromIndex && index <= toIndex) return -height;
  if (toIndex < fromIndex && index >= toIndex && index < fromIndex) return height;
  return 0;
}

/**
 * The gap the dragged row will drop into: where it will sit once the
 * other rows have shifted. Null when the drop would change nothing.
 */
export function resolveReorderSlot(rows: readonly RowBox[], fromIndex: number, toIndex: number): RowBox | null {
  const dragged = rows[fromIndex];
  if (!dragged || toIndex === fromIndex) return null;
  const height = dragged.bottom - dragged.top;
  if (toIndex < fromIndex) {
    const top = rows[toIndex].top;
    return { top, bottom: top + height };
  }
  const bottom = rows[toIndex].bottom;
  return { top: bottom - height, bottom };
}
