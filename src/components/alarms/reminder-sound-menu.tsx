"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Play, Volume2, VolumeX } from "lucide-react";
import { COMPLETION_SOUNDS, type CompletionSoundId } from "@/lib/audio/completion-sounds";

type ReminderSoundMenuProps = {
  soundId: CompletionSoundId;
  onSelect: (id: CompletionSoundId) => void;
  onPreview: (id: CompletionSoundId) => void;
  onPrime: () => void;
};

/**
 * Phase 7E.3 — a sound-only picker for Reminders, deliberately **not** a
 * reuse of the shared `SoundMenu` (`components/audio/`): that component
 * always renders its own "Ring duration" section unconditionally — no
 * prop exists to hide it, and it's also used, unmodified, by Countdown
 * and Pomodoro. Per the Phase 7E.1 freeze, Reminder MVP has no
 * ring-duration UI at all (it always stores `ringDuration: "once"`), so
 * modifying the shared component to add an optional hide-ring-duration
 * prop would touch two unrelated, frozen tools for a Reminder-only need.
 * This small, independent sibling avoids that risk entirely — mirroring
 * the exact "separate component, sharing only pure utilities/patterns,
 * never a shared wrapper" precedent `DeleteAlarmDialog` already
 * established alongside `AlarmFormDialog`. Sound preview/priming
 * behavior (`onPreview`/`onPrime`) is supplied by the caller via the
 * existing, unmodified `useCompletionSound` hook — no second audio
 * engine.
 */
export function ReminderSoundMenu({ soundId, onSelect, onPreview, onPrime }: ReminderSoundMenuProps) {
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
        aria-label="Reminder sound settings"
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
          <p className="px-2 pb-1 pt-1 text-xs font-medium uppercase tracking-wide text-foreground-muted">Reminder sound</p>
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
                      isSelected ? "font-medium text-foreground" : "text-foreground-muted hover:text-foreground"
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
        </div>
      )}
    </div>
  );
}
