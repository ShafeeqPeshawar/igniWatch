"use client";

import type { KeyboardEvent } from "react";
import { AMBIENT_SOUNDS, type AmbientSoundId } from "@/lib/audio/ambient-sounds";

type AmbientSoundSelectorProps = {
  value: AmbientSoundId | null;
  onChange: (soundId: AmbientSoundId) => void;
};

/**
 * Phase 8A — the one functional piece of the Phase 8A shell: a true
 * `radiogroup`/`radio` selector over the three-sound catalogue, the same
 * roving-tabindex arrow-key pattern `AnalogAccentSelector` already
 * established (ArrowLeft/Up moves back, ArrowRight/Down moves forward,
 * wrapping at the ends) — appropriate here for the same reason it was
 * there: a small set of genuinely mutually-exclusive named options.
 * Selecting a card only ever updates which one sound is chosen; it never
 * starts playback itself (see use-ambient-sound.ts/ambient-playback.ts —
 * only an explicit Play action may begin audio).
 */
export function AmbientSoundSelector({ value, onChange }: AmbientSoundSelectorProps) {
  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const currentIndex = AMBIENT_SOUNDS.findIndex((sound) => sound.id === value);
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % AMBIENT_SOUNDS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = currentIndex === -1 ? 0 : (currentIndex - 1 + AMBIENT_SOUNDS.length) % AMBIENT_SOUNDS.length;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      onChange(AMBIENT_SOUNDS[nextIndex].id);
    }
  };

  return (
    <div role="radiogroup" aria-label="Ambient sound" className="grid gap-3 sm:grid-cols-3">
      {AMBIENT_SOUNDS.map((sound) => {
        const selected = sound.id === value;
        return (
          <button
            key={sound.id}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected || (value === null && sound.id === AMBIENT_SOUNDS[0].id) ? 0 : -1}
            onClick={() => onChange(sound.id)}
            onKeyDown={handleKeyDown}
            className={`flex flex-col items-start rounded-lg border p-4 text-left transition-colors duration-150 ${
              selected ? "border-accent bg-accent/5" : "border-border bg-surface hover:border-accent/40"
            }`}
          >
            <span className="text-sm font-semibold text-foreground">{sound.label}</span>
            <span className="mt-1 text-xs text-foreground-muted">{sound.description}</span>
          </button>
        );
      })}
    </div>
  );
}
