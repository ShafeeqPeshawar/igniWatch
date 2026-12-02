"use client";

import type { KeyboardEvent } from "react";
import type { AnalogAccent } from "@/lib/analog/analog-preferences";

type AnalogAccentSelectorProps = {
  value: AnalogAccent;
  onChange: (accent: AnalogAccent) => void;
  /** A distinct, meaningful group label per instance (e.g. "Stopwatch analog accent") — see docs/ACCESSIBILITY.md. */
  ariaLabel: string;
};

/**
 * Four curated colour swatches — Ember, Precision Blue, Emerald, Graphite
 * — not a segmented text control (four labels, one of them "Precision
 * Blue", would be far too wide for the same reason the face selector
 * stays swatch/pill-sized rather than growing a fifth option; see
 * docs/ARCHITECTURE.md, Phase 6E5.1). Each swatch's visible colour comes
 * from a small, static, hardcoded mapping — never a dynamically
 * constructed Tailwind class or a raw stored value turned into CSS. Ember
 * intentionally has no dedicated `--analog-accent-ember` custom property
 * (see globals.css, Phase 6E5.2): it references the existing global
 * `--accent` directly, since Ember *is* that colour, not a duplicate of
 * it — the swatch showing it is not a "global recolour," just a read of
 * the current brand accent value.
 *
 * True `radiogroup`/`radio` semantics (unlike the sibling `role="group"`/
 * `aria-pressed` toggles elsewhere in this app) — a deliberate choice for
 * this control specifically: four genuinely mutually-exclusive named
 * options benefit from standard roving-tabindex arrow-key navigation
 * (ArrowLeft/Right/Up/Down move the selection, wrapping at the ends,
 * matching the ARIA Authoring Practices radiogroup pattern) rather than
 * Tab stopping on every swatch individually. Each option exposes its real
 * product name via `aria-label`/`title` — a screen reader announces
 * "Precision Blue, radio button", never "blue button".
 */
// Exported (not just a local constant) so it has a plain, non-JSX,
// non-DOM-dependent testable surface — see analog-accent-selector.test.ts.
//
// `swatchClass` is a complete, static utility class per swatch (so Tailwind
// sees it at build time), not an inline `style` attribute: the production
// CSP is `style-src 'self'`, which blocks server-rendered style attributes
// and left the dots blank. `colorVar` is the same token, kept as data.
export const ANALOG_ACCENT_SWATCHES: ReadonlyArray<{
  id: AnalogAccent;
  label: string;
  colorVar: string;
  swatchClass: string;
}> = [
  // --accent-ember, not --accent: inside a timer colour scope --accent is
  // the *selected* colour, and the Ember swatch must still show Ember.
  { id: "ember", label: "Ember", colorVar: "var(--accent-ember)", swatchClass: "bg-[var(--accent-ember)]" },
  {
    id: "precision-blue",
    label: "Precision Blue",
    colorVar: "var(--analog-accent-precision-blue)",
    swatchClass: "bg-[var(--analog-accent-precision-blue)]",
  },
  {
    id: "emerald",
    label: "Emerald",
    colorVar: "var(--analog-accent-emerald)",
    swatchClass: "bg-[var(--analog-accent-emerald)]",
  },
  {
    id: "graphite",
    label: "Graphite",
    colorVar: "var(--analog-accent-graphite)",
    swatchClass: "bg-[var(--analog-accent-graphite)]",
  },
];

export function AnalogAccentSelector({ value, onChange, ariaLabel }: AnalogAccentSelectorProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const currentIndex = ANALOG_ACCENT_SWATCHES.findIndex((swatch) => swatch.id === value);
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (currentIndex + 1) % ANALOG_ACCENT_SWATCHES.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (currentIndex - 1 + ANALOG_ACCENT_SWATCHES.length) % ANALOG_ACCENT_SWATCHES.length;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      onChange(ANALOG_ACCENT_SWATCHES[nextIndex].id);
      // Roving tabindex: focus follows the selection, so the focused swatch
      // is never the one that just became tabIndex -1.
      const next = event.currentTarget.parentElement?.children[nextIndex];
      if (next instanceof HTMLElement) next.focus();
    }
  };

  return (
    <div role="radiogroup" aria-label={ariaLabel} className="inline-flex items-center gap-1.5">
      {ANALOG_ACCENT_SWATCHES.map((swatch) => {
        const selected = swatch.id === value;
        return (
          <button
            key={swatch.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={swatch.label}
            title={swatch.label}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(swatch.id)}
            onKeyDown={handleKeyDown}
            className={`flex h-9 w-9 items-center justify-center rounded-full border-2 transition-colors duration-150 ${
              selected ? "border-foreground" : "border-transparent hover:border-border"
            }`}
          >
            <span aria-hidden="true" className={`h-4 w-4 rounded-full border border-border/50 ${swatch.swatchClass}`} />
          </button>
        );
      })}
    </div>
  );
}
