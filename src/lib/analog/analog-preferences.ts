/**
 * The analog-timepiece customization domain — deliberately separate from
 * DisplayMode ("digital"/"analog", see use-stopwatch-display-mode.ts /
 * use-world-clock-display-mode.ts) and from SiteTheme ("light"/"dark", see
 * components/theme). Those two concepts already exist and mean something
 * different: DisplayMode picks digital vs. analog; SiteTheme picks the
 * whole site's light/dark palette. AnalogFace and AnalogAccent below are a
 * third and fourth, additive axis that only ever matters once Analog mode
 * is already selected — approved product terminology from the Phase 6E1
 * planning report, frozen here as the shared types both Stopwatch and
 * World Clock build their own independent preferences from (see
 * hooks/use-stopwatch-analog-face.ts and its three siblings).
 *
 * Framework-independent by the same discipline as every other lib/ module
 * in this codebase (lib/timing, lib/timezone, lib/audio): no React, no
 * localStorage access here — resolveStoredAnalogFace/resolveStoredAnalogAccent
 * are pure (raw: string | null) => value functions, unit tested directly,
 * matching resolveStoredSoundPreference (lib/audio/completion-sounds.ts)
 * and resolveStoredDisplayMode's exact single-branch-fallback shape.
 *
 * Both resolvers only ever return one of their own known literal union
 * members — never the raw input, never a derived/transformed string. This
 * is what makes it safe for a caller to later use the resolved value as a
 * CSS class/token lookup key without separately re-validating it: an
 * unrecognized or tampered stored identifier can never surface as anything
 * other than the safe default.
 */

export type AnalogFace = "precision" | "minimal" | "classic";

export const DEFAULT_ANALOG_FACE: AnalogFace = "precision";

const VALID_ANALOG_FACES = new Set<string>(["precision", "minimal", "classic"]);

/**
 * Precision is the safe fallback for anything that isn't exactly one of
 * the three known face ids — missing, empty, malformed, or unrecognized
 * values all resolve the same way. All three faces — Precision, Minimal
 * (Phase 6E3), and Classic (Phase 6E4) — are implemented, human-visually
 * approved, and selectable on both Stopwatch and World Clock (see
 * docs/ARCHITECTURE.md).
 */
export function resolveStoredAnalogFace(raw: string | null): AnalogFace {
  if (raw !== null && VALID_ANALOG_FACES.has(raw)) return raw as AnalogFace;
  return DEFAULT_ANALOG_FACE;
}

export type AnalogAccent = "ember" | "precision-blue" | "emerald" | "graphite";

export const DEFAULT_ANALOG_ACCENT: AnalogAccent = "ember";

const VALID_ANALOG_ACCENTS = new Set<string>(["ember", "precision-blue", "emerald", "graphite"]);

/**
 * Ember is the safe fallback, same shape as resolveStoredAnalogFace above.
 * All four accents — Ember, Precision Blue, Emerald, and Graphite — are
 * implemented, human real-browser visually approved, and selectable on
 * both Stopwatch and World Clock (Phase 6E5.2-6E5.4). Ember is the one
 * accent with no dedicated `--analog-accent-*` token of its own: it reads
 * the existing sitewide `--accent` directly (see globals.css), since
 * Ember *is* that colour, not a duplicate of it (see docs/ARCHITECTURE.md).
 */
export function resolveStoredAnalogAccent(raw: string | null): AnalogAccent {
  if (raw !== null && VALID_ANALOG_ACCENTS.has(raw)) return raw as AnalogAccent;
  return DEFAULT_ANALOG_ACCENT;
}
