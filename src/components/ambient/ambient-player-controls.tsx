"use client";

import { Pause, Play } from "lucide-react";

type AmbientPlayerControlsProps = {
  disabled: boolean;
  isPlaying: boolean;
  volume: number;
  muted: boolean;
  onPlay: () => void;
  onPause: () => void;
  onChangeVolume: (volume: number) => void;
  onChangeMuted: (muted: boolean) => void;
};

/**
 * Phase 8A — the player-control shell. `disabled` is true for the whole
 * of Phase 8A (no audio asset exists yet — see docs/ARCHITECTURE.md,
 * "Phase 8A"): every control below is wired to its real
 * `use-ambient-sound.ts` action, but a native `disabled` attribute means
 * none of them can actually fire, so Phase 8A can never reach a
 * "playing" state with no real sound behind it. Phase 8B removes exactly
 * one prop (`disabled`) and this component's actual behavior is already
 * final — no rewrite, no temporary code being discarded.
 *
 * Plain native `<button>`s throughout, matching every other icon/text
 * button in this codebase (e.g. `alarm-row.tsx`'s Edit/Delete/Clear,
 * `sound-menu.tsx`'s trigger) rather than the shared `Button` primitive,
 * which is sized for pill-shaped primary actions, not a square icon
 * toggle or a compact text toggle.
 */
export function AmbientPlayerControls({
  disabled,
  isPlaying,
  volume,
  muted,
  onPlay,
  onPause,
  onChangeVolume,
  onChangeMuted,
}: AmbientPlayerControlsProps) {
  return (
    <div className="mt-6 flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <button
          type="button"
          disabled={disabled}
          aria-label={isPlaying ? "Pause ambient sound" : "Play ambient sound"}
          onClick={isPlaying ? onPause : onPlay}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-foreground transition-colors duration-150 hover:border-accent/40 disabled:pointer-events-none disabled:opacity-50"
        >
          {isPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
        </button>

        <div className="flex min-w-0 flex-1 items-center gap-2">
          <label htmlFor="ambient-volume" className="sr-only">
            Ambient sound volume
          </label>
          <input
            id="ambient-volume"
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={volume}
            disabled={disabled}
            onChange={(event) => onChangeVolume(Number(event.target.value))}
            aria-valuetext={`${Math.round(volume * 100)} percent`}
            className="w-full accent-accent disabled:opacity-50"
          />
        </div>

        <button
          type="button"
          disabled={disabled}
          aria-pressed={muted}
          aria-label={muted ? "Unmute ambient sound" : "Mute ambient sound"}
          onClick={() => onChangeMuted(!muted)}
          className="shrink-0 rounded-md px-3 py-2 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
        >
          {muted ? "Muted" : "Mute"}
        </button>
      </div>

      <p className="text-xs text-foreground-muted">Playback arrives in a future update — these controls are a preview of the player&apos;s final shape.</p>
    </div>
  );
}
