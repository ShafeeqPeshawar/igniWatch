/**
 * Pure domain logic for the Stopwatch Focus Workspace (Phase 6F) —
 * position/size/lock geometry only. Framework-independent by the same
 * discipline as every other lib/ module in this codebase: no React, no
 * `window`/`document`, no `localStorage`, no Pointer Events. Every
 * function takes its inputs explicitly and returns a plain value, so it
 * stays trivially unit-testable with literal numbers, matching
 * lib/timing and lib/analog's own conventions. Backs both the shipped,
 * human-approved Digital Focus Workspace (Phase 6F3) and the shipped,
 * human-approved Analog one (Phase 6F4) — the two independent
 * constraint/default constants below
 * (`DIGITAL_WIDGET_CONSTRAINTS`/`ANALOG_WIDGET_CONSTRAINTS`, etc.) are
 * why this module has no opinion of its own about which mode is "done."
 *
 * **Representation decision (Phase 6F2, recorded here — see
 * docs/ARCHITECTURE.md for the full comparison):** a HYBRID model —
 * pixel width/height (`WidgetGeometry.widthPx`/`heightPx`) plus a
 * normalized anchor position (`xFraction`/`yFraction`, 0-1, expressed as
 * a fraction of the widget's own *travel range* within the workspace,
 * not a fraction of the raw viewport). Two alternatives were rejected:
 *
 * - Fully normalized width/height (fractions of the viewport) would make
 *   the widget's PHYSICAL on-screen size change whenever the browser
 *   window is resized, even though the user never touched a resize
 *   handle — wrong for a precision timepiece a user deliberately sized.
 * - Fully raw pixel position would require an extra explicit
 *   "re-center proportionally" rule to feel intentional after a large
 *   viewport change; clamping a fraction-of-travel-range position is
 *   simpler and self-evidently bounded (never needs a separate
 *   off-screen check — the fraction itself can only ever be 0-1).
 *
 * The hybrid gives both required properties for free: size is literally
 * stable across ordinary viewport resizing (it's just a stored number),
 * and position always resolves to a safely-on-screen pixel value for
 * *whatever* the current bounds are, via `resolvePixelPosition` below —
 * no separate "is this now off-screen" check is ever needed, since an
 * xFraction/yFraction of 0-1 can only ever describe a point inside the
 * widget's travel range by construction.
 *
 * Storage vs. resolution are deliberately separate concerns: committing a
 * geometry (`WorkspaceWidget`'s `onWorkspaceChange`, called once per
 * drag/resize gesture on `pointerup`/`pointercancel` — see
 * `components/workspace/workspace-widget.tsx`) stores exactly what the
 * user chose, unclamped against any particular viewport.
 * `resolveEffectiveGeometry` below is what's called at render/read time
 * to safely reconcile stored intent against the *current* workspace
 * bounds — it never mutates what's stored, so a user's chosen size is
 * preserved and restored exactly once the viewport is big enough again,
 * rather than being silently overwritten the moment it temporarily
 * doesn't fit.
 */

export type WidgetGeometry = {
  /** Pixels — the user's deliberately chosen width. Stable across ordinary viewport resizing. */
  widthPx: number;
  /** Pixels — the user's deliberately chosen height. Stable across ordinary viewport resizing. */
  heightPx: number;
  /** 0-1 — how far across the widget's own horizontal travel range (workspace width minus widget width) it sits. 0 = flush left, 1 = flush right. */
  xFraction: number;
  /** 0-1 — same idea, vertically. 0 = flush top, 1 = flush bottom. */
  yFraction: number;
};

export type WorkspaceBounds = {
  widthPx: number;
  heightPx: number;
};

export type WidgetConstraints = {
  minWidthPx: number;
  minHeightPx: number;
  maxWidthPx?: number;
  maxHeightPx?: number;
  /**
   * true for Analog — width and height must always stay equal, so the
   * circular instrument inside is never stretched into an ellipse. When
   * true, `resolveEffectiveGeometry` derives height from the (clamped)
   * width and ignores the stored height entirely, rather than trusting
   * two independently-stored dimensions to already agree.
   */
  lockAspectRatio?: boolean;
};

export type StopwatchWorkspaceState = {
  geometry: WidgetGeometry;
  /**
   * Locked means ONLY that movement and resizing are disabled — it must
   * never imply disabling Start/Pause/Lap/Reset or any other stopwatch
   * control (see docs/ARCHITECTURE.md, Phase 6F). Defaults to false.
   */
  locked: boolean;
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Fractions are always meaningful clamped to 0-1 — never rejected outright, since any numeric value still describes "as far as possible in that direction." */
export function clampFraction(value: number): number {
  if (!isFiniteNumber(value)) return 0.5;
  return clampNumber(value, 0, 1);
}

/**
 * The Digital constants below are the **human-visually-approved, final
 * values** for the shipped Digital Focus Workspace (Phase 6F3,
 * approved through 6F3.7): `DIGITAL_WIDGET_CONSTRAINTS` bounds free
 * resize to 360×180 (minimum) through 1000×480 (maximum), and
 * `DEFAULT_DIGITAL_WIDGET_GEOMETRY` (560×280) is where a workspace
 * starts before the user ever resizes it — the same footprint the
 * embedded, non-workspace Digital display has always used, so the first
 * resize experience starts from an already-familiar size. All three
 * points double as the exact calibration references
 * `digital-workspace-presentation.ts` interpolates the instrument's
 * continuous digit size and controls gap across (48px/80px/176px digit
 * font size at min/default/max respectively) — the geometry constants
 * and the presentation calibration are two views of the same three
 * reference points, kept in sync by the presentation module importing
 * these constants directly rather than duplicating the numbers. The
 * widget's own CSS additionally treats these as a *minimum* footprint
 * (`min-width`/`min-height`, not a hard size — see `WorkspaceWidget`),
 * so content can never be clipped even where these hand-estimated (not
 * pixel-measured in a real browser) numbers run generous or tight.
 */
export const DEFAULT_DIGITAL_WIDGET_GEOMETRY: WidgetGeometry = {
  widthPx: 560,
  heightPx: 280,
  xFraction: 0.5,
  yFraction: 0.5,
};

/**
 * Analog values (Phase 6F4 — implemented and fully human-approved; see
 * `analog-workspace-presentation.ts` for how these drive the live dial
 * size): default (440px) and maximum (600px) were approved as originally
 * proposed. The minimum went through one round of human review (Phase
 * 6F4.1): an initial 220px candidate — reasoned from the existing
 * embedded (non-focus) dial's 256px floor, the same "workspace minimum
 * can go smaller than embedded" relationship Digital's own 360×180
 * established — was technically valid (square, clamped correctly, both
 * faces' numeral ring/subdial still legible) but was rejected on
 * visual-hierarchy grounds: at 220px the dial read as visually
 * subordinate to the fixed-size Stopwatch action capsule, undermining
 * the timepiece-as-hero-element product principle. The revised minimum,
 * 280px, was subsequently human-reviewed and approved — still
 * substantially smaller than the 440px default, but large enough to
 * keep the dial the visually dominant element against the fixed action
 * controls. The maximum (600px) is a deliberately bounded ceiling —
 * generous enough to feel like a real "make it big" option, small
 * enough to comfortably fit a typical laptop viewport without forcing
 * scroll.
 */
export const DEFAULT_ANALOG_WIDGET_GEOMETRY: WidgetGeometry = {
  widthPx: 440,
  heightPx: 440,
  xFraction: 0.5,
  yFraction: 0.5,
};

export const DIGITAL_WIDGET_CONSTRAINTS: WidgetConstraints = {
  minWidthPx: 360,
  minHeightPx: 180,
  maxWidthPx: 1000,
  maxHeightPx: 480,
};

/** `lockAspectRatio: true` — see WidgetConstraints above; minWidthPx/minHeightPx and maxWidthPx/maxHeightPx are kept equal for the same reason (a genuinely square widget can never be asked to differ on one axis). See the rationale above `DEFAULT_ANALOG_WIDGET_GEOMETRY` for where 280/600 come from. */
export const ANALOG_WIDGET_CONSTRAINTS: WidgetConstraints = {
  minWidthPx: 280,
  minHeightPx: 280,
  maxWidthPx: 600,
  maxHeightPx: 600,
  lockAspectRatio: true,
};

export const DEFAULT_STOPWATCH_WORKSPACE_STATE_DIGITAL: StopwatchWorkspaceState = {
  geometry: DEFAULT_DIGITAL_WIDGET_GEOMETRY,
  locked: false,
};

export const DEFAULT_STOPWATCH_WORKSPACE_STATE_ANALOG: StopwatchWorkspaceState = {
  geometry: DEFAULT_ANALOG_WIDGET_GEOMETRY,
  locked: false,
};

/**
 * Reconciles a stored (or default) geometry against the *current*
 * workspace bounds and this widget's constraints — the single place
 * "can this geometry actually be shown right now" is decided. Purely
 * additive/defensive: never widens beyond what was stored, only narrows
 * to what's currently valid.
 *
 * Width/height are clamped to `[min, min(max ?? bounds, bounds)]` — the
 * widget can never be asked to exceed the workspace it lives in, even if
 * no explicit `maxWidthPx`/`maxHeightPx` was supplied. When
 * `lockAspectRatio` is set, width and height are resolved together as a
 * single square size, clamped against *both* the width bound and the
 * height bound at once (never against width alone) — a square derived
 * only from the width bound could still overflow a workspace that's
 * short but wide, which is exactly the shape a Focus Workspace container
 * can legitimately be. This is what guarantees a circular face can never
 * end up non-square *or* overflow either dimension.
 */
export function resolveEffectiveGeometry(
  stored: WidgetGeometry,
  bounds: WorkspaceBounds,
  constraints: WidgetConstraints,
): WidgetGeometry {
  let widthPx: number;
  let heightPx: number;

  if (constraints.lockAspectRatio) {
    const maxSquareSize = Math.max(
      constraints.minWidthPx,
      Math.min(
        constraints.maxWidthPx ?? Infinity,
        constraints.maxHeightPx ?? Infinity,
        bounds.widthPx,
        bounds.heightPx,
      ),
    );
    widthPx = clampNumber(stored.widthPx, constraints.minWidthPx, maxSquareSize);
    heightPx = widthPx;
  } else {
    const maxWidth = Math.max(
      constraints.minWidthPx,
      Math.min(constraints.maxWidthPx ?? bounds.widthPx, bounds.widthPx),
    );
    const maxHeight = Math.max(
      constraints.minHeightPx,
      Math.min(constraints.maxHeightPx ?? bounds.heightPx, bounds.heightPx),
    );
    widthPx = clampNumber(stored.widthPx, constraints.minWidthPx, maxWidth);
    heightPx = clampNumber(stored.heightPx, constraints.minHeightPx, maxHeight);
  }

  return {
    widthPx,
    heightPx,
    xFraction: clampFraction(stored.xFraction),
    yFraction: clampFraction(stored.yFraction),
  };
}

/**
 * Converts an already-effective (post-`resolveEffectiveGeometry`)
 * geometry into a concrete top-left pixel position for the current
 * bounds. The travel range (`bounds - widget size`) is clamped to a
 * minimum of 0 so a widget that exactly fills (or, defensively, ever
 * exceeds) the workspace never produces a negative travel range — it
 * simply has nowhere to travel, and sits flush at the origin.
 */
export function resolvePixelPosition(
  geometry: WidgetGeometry,
  bounds: WorkspaceBounds,
): { xPx: number; yPx: number } {
  const travelWidth = Math.max(0, bounds.widthPx - geometry.widthPx);
  const travelHeight = Math.max(0, bounds.heightPx - geometry.heightPx);
  return {
    xPx: geometry.xFraction * travelWidth,
    yPx: geometry.yFraction * travelHeight,
  };
}

/**
 * Validates a raw, untrusted parsed-JSON value (from storage) into a
 * genuine `WidgetGeometry`, or falls back to `fallback` for anything
 * that isn't exactly the expected shape — missing fields, wrong types,
 * NaN/Infinity (rejected by `isFiniteNumber`), non-positive width/height,
 * or a non-object value entirely (including arrays and `null`). Position
 * fractions are clamped rather than rejected, matching
 * `resolveEffectiveGeometry`'s own "narrow, don't discard" philosophy —
 * a slightly out-of-range stored fraction (e.g. from a future format
 * change) still describes a meaningful position once clamped.
 */
export function resolveStoredWidgetGeometry(raw: unknown, fallback: WidgetGeometry): WidgetGeometry {
  if (typeof raw !== "object" || raw === null) return fallback;
  const candidate = raw as Record<string, unknown>;

  if (
    !isFiniteNumber(candidate.widthPx) ||
    !isFiniteNumber(candidate.heightPx) ||
    !isFiniteNumber(candidate.xFraction) ||
    !isFiniteNumber(candidate.yFraction) ||
    candidate.widthPx <= 0 ||
    candidate.heightPx <= 0
  ) {
    return fallback;
  }

  return {
    widthPx: candidate.widthPx,
    heightPx: candidate.heightPx,
    xFraction: clampFraction(candidate.xFraction),
    yFraction: clampFraction(candidate.yFraction),
  };
}

/**
 * Validates a raw, untrusted parsed-JSON value into a genuine
 * `StopwatchWorkspaceState` — `{ geometry, locked }` — or falls back to
 * `fallback` for anything malformed. `locked` defaults to `false`
 * whenever it isn't literally the boolean `true`, the same
 * single-branch-fallback shape every Phase 6E resolver already uses.
 */
export function resolveStoredWorkspaceState(raw: unknown, fallback: StopwatchWorkspaceState): StopwatchWorkspaceState {
  if (typeof raw !== "object" || raw === null) return fallback;
  const candidate = raw as Record<string, unknown>;

  return {
    geometry: resolveStoredWidgetGeometry(candidate.geometry, fallback.geometry),
    locked: candidate.locked === true,
  };
}
