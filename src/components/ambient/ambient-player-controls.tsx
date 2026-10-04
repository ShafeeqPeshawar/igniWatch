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
 * Phase 8A/8B — the player-control shell. `disabled` existed throughout
 * Phase 8A and the first half of Phase 8B purely because no audio asset
 * existed at the catalogue's `assetPath`s — enabling the controls
 * without one would have meant Play silently failing against a missing
 * file, exactly the "fake playback" this shell deliberately avoided.
 * Now that the three product-owner-supplied local MP3s are in place
 * (see docs/ARCHITECTURE.md, "Phase 8B"), `ambient-sounds-app.tsx`
 * passes `disabled={false}` — no rewrite of this component was needed,
 * exactly as planned. The prop itself is kept (not removed) since the
 * underlying playback engine already handles a load/play failure
 * silently rather than crashing; a future, explicitly-designed
 * user-facing failure state could reuse it without a new prop.
 *
 * Plain native `<button>`s throughout, matching every other icon/text
 * button in this codebase (e.g. `alarm-row.tsx`'s Edit/Delete/Clear,
 * `sound-menu.tsx`'s trigger) rather than the shared `Button` primitive,
 * which is sized for pill-shaped primary actions, not a square icon
 * toggle or a compact text toggle.
 *
 * **Human-found UX fix (Phase 8B human audio testing):** the volume
 * slider worked correctly, but its own real-browser test found a
 * sighted user could reasonably mistake the bare horizontal track for
 * an audio progress/seek bar rather than a volume control, since
 * nothing but `aria-label` (invisible to sighted users) said otherwise.
 * Fixed with a visible "Volume" `<label>` stacked directly above the
 * slider (matching the small-caps field-label style already used
 * elsewhere, e.g. `reminder-form-dialog.tsx`'s "Reminder"/"When"
 * labels) rather than beside it, specifically so the label never
 * competes with Play/Pause or Mute for horizontal room at narrow
 * widths — a discoverability/accessibility refinement, not an audio
 * behavior change. The label is the input's sole accessible name (no
 * separate `aria-label` on the input itself), so the accessible name
 * stays exactly "Volume," never a duplicated "Volume Volume."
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

        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor="ambient-volume" className="text-xs font-medium uppercase tracking-wide text-foreground-muted">
            Volume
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
    </div>
  );
}
