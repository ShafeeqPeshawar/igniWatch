"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Play, Volume2, VolumeX } from "lucide-react";
import { COMPLETION_SOUNDS, type CompletionSoundId } from "@/lib/audio/completion-sounds";
import { RING_DURATIONS, type RingDurationId } from "@/lib/audio/alarm-schedule";

type SoundMenuProps = {
  soundId: CompletionSoundId;
  onSelect: (id: CompletionSoundId) => void;
  onPreview: (id: CompletionSoundId) => void;
  ringDuration: RingDurationId;
  onSelectRingDuration: (id: RingDurationId) => void;
  onPrime: () => void;
};

// A compact popover, not a permanently visible settings panel — the
// discreet trigger button stays the same size/position the plain on/off
// toggle occupied before. Two sections: which sound, and how long it
// repeats. Selecting an option and previewing a sound are separate
// controls in each row, so you can audition a sound before committing to
// it without changing your current selection. The menu stays open across
// selections (it only closes on Escape or a click outside) since there
// are now two related settings to adjust in one visit, not one.
//
// Tool-agnostic by design (no Countdown- or Pomodoro-specific logic) —
// moved here from components/countdown/ once Pomodoro needed to reuse it
// unmodified, per docs/ARCHITECTURE.md's dependency/structure policy on
// relocating genuinely shared code rather than duplicating it.
export function SoundMenu({
  soundId,
  onSelect,
  onPreview,
  ringDuration,
  onSelectRingDuration,
  onPrime,
}: SoundMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const isOff = soundId === "none";

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => {
          onPrime();
          setOpen((value) => !value);
        }}
        aria-label="Completion sound settings"
        aria-haspopup="true"
        aria-expanded={open}
        className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
      >
        {isOff ? (
          <VolumeX className="h-[18px] w-[18px]" aria-hidden="true" />
        ) : (
          <Volume2 className="h-[18px] w-[18px]" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-12 z-10 w-64 rounded-xl border border-border bg-surface p-2 shadow-md">
          <p className="px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-foreground-muted">
            Completion sound
          </p>
          <ul className="flex flex-col">
            {COMPLETION_SOUNDS.map((sound) => {
              const isSelected = sound.id === soundId;
              return (
                <li key={sound.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onPrime();
                      onSelect(sound.id);
                    }}
                    aria-pressed={isSelected}
                    className={`flex flex-1 items-center gap-2 rounded-md px-2 py-2 text-left text-sm transition-colors duration-150 ${
                      isSelected
                        ? "font-medium text-foreground"
                        : "text-foreground-muted hover:text-foreground"
                    }`}
                  >
                    <Check
                      className={`h-4 w-4 shrink-0 text-accent ${isSelected ? "opacity-100" : "opacity-0"}`}
                      aria-hidden="true"
                    />
                    {sound.label}
                  </button>

                  {sound.id !== "none" && (
                    <button
                      type="button"
                      onClick={() => {
                        onPrime();
                        onPreview(sound.id);
                      }}
                      aria-label={`Preview ${sound.label}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-foreground-muted transition-colors duration-150 hover:bg-background hover:text-foreground"
                    >
                      <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="my-2 border-t border-border" />

          <p className="px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-foreground-muted">
            Ring duration
          </p>
          <div role="group" aria-label="Ring duration" className="grid grid-cols-2 gap-1.5 p-1">
            {RING_DURATIONS.map((duration) => {
              const isSelected = duration.id === ringDuration;
              return (
                <button
                  key={duration.id}
                  type="button"
                  onClick={() => {
                    onPrime();
                    onSelectRingDuration(duration.id);
                  }}
                  aria-pressed={isSelected}
                  className={`rounded-md border px-2 py-1.5 text-xs font-medium transition-colors duration-150 ${
                    isSelected
                      ? "border-accent-solid bg-accent-solid text-white"
                      : "border-border text-foreground-muted hover:border-accent/40 hover:text-foreground"
                  }`}
                >
                  {duration.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
