"use client";

import type { AnalogFace } from "@/lib/analog/analog-preferences";

type AnalogFaceSelectorProps = {
  face: AnalogFace;
  onChange: (face: AnalogFace) => void;
  /** A distinct, meaningful group label per instance (e.g. "Stopwatch analog face") — see docs/ACCESSIBILITY.md. */
  ariaLabel: string;
};

/**
 * Precision / Minimal / Classic — Classic became selectable in Phase 6E4,
 * exactly the one-line addition to this array the Phase 6E3 comment here
 * anticipated: no second selector component, no rewritten control (see
 * docs/ARCHITECTURE.md).
 *
 * One shared component for both Stopwatch and World Clock, unlike
 * DisplayModeToggle/LocalHeroModeToggle (which stayed as two separate,
 * near-identical components because their *sizing* was tied to different
 * sibling toggles on each page): the face options and behaviour here are
 * byte-identical for both tools, and a shared component means a future
 * face only has to be added once, not synchronized across two files.
 *
 * Same accessible segmented-control shape as every other toggle in this
 * app: real `<button>`s in a `role="group"`, `aria-pressed` carrying the
 * actual selected state (never colour-only — the selected pill also gets
 * a solid fill and text-colour change), inherited `:focus-visible`.
 */
// Exported (not just a local constant) so it has a plain, non-JSX,
// non-DOM-dependent testable surface — see analog-face-selector.test.ts.
export const ANALOG_FACE_SELECTOR_OPTIONS: ReadonlyArray<{ id: AnalogFace; label: string }> = [
  { id: "precision", label: "Precision" },
  { id: "minimal", label: "Minimal" },
  { id: "classic", label: "Classic" },
];

export function AnalogFaceSelector({ face, onChange, ariaLabel }: AnalogFaceSelectorProps) {
  return (
    <div role="group" aria-label={ariaLabel} className="inline-flex items-center gap-1 rounded-full border border-border bg-surface p-1">
      {ANALOG_FACE_SELECTOR_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          onClick={() => onChange(option.id)}
          aria-pressed={face === option.id}
          className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors duration-150 ${
            face === option.id ? "bg-accent-solid text-white" : "text-foreground-muted hover:text-foreground"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
