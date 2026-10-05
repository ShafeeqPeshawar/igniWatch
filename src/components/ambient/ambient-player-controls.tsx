"use client";

import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import type { AmbientPlaybackStatus } from "@/lib/audio/ambient-playback";

type AmbientPlayerControlsProps = {
  status: AmbientPlaybackStatus;
  volume: number;
  muted: boolean;
  onPlay: () => void;
  onPause: () => void;
  onChangeVolume: (volume: number) => void;
  onChangeMuted: (muted: boolean) => void;
};

/**
 * Phase 8A-8D — the player-control shell. Took a `disabled: boolean` prop
 * throughout Phase 8A/8B (true while no audio asset existed, then always
 * `false` once the three product-owner-supplied MP3s landed). Phase 8D
 * replaces that single boolean with the real `status` the controls were
 * always ultimately reflecting — `AmbientPlaybackStatus`, the exact same
 * type `use-ambient-sound.ts` already exposes — now that a fourth status,
 * `"interrupted"`, has a real, distinct meaning: Ambient was playing and
 * an Alarm took over. Only Play/Pause is disabled while interrupted —
 * Volume and Mute/Unmute stay fully usable (per the frozen Phase 8D
 * decision that changing either must never resume Ambient, and that the
 * engine's own `setVolume`/`setMuted` only ever touch the paused
 * element's properties, never calling `.play()`). The guard is real, not
 * cosmetic: `ambient-playback.ts`'s `playAmbientSound` itself refuses to
 * transition out of `"interrupted"`, so even a stray `onClick` could
 * never audibly override an active Alarm — this component's `disabled`
 * attribute is a second, belt-and-suspenders layer, not the only one.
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
 *
 * **Phase 8D "Paused for alarm" notice** reuses this exact same
 * conditional-paragraph slot (plain text, `text-xs text-foreground-muted`,
 * no live region — the Alarm ringing surface's own existing `role="alert"`
 * is already the assertive, attention-demanding announcement; this is
 * secondary, passive status text, not a second interrupt).
 *
 * **Phase 8F human-found UX refinement, final layout.** Real-browser review
 * first found the text-only Mute/Muted control less immediately
 * understandable than a conventional speaker icon — fixed with
 * `lucide-react`'s existing `Volume2`/`VolumeX` pair (already this
 * project's general-purpose icon library, no new dependency), `aria-hidden`
 * and purely decorative, beside the approved visible "Mute"/"Unmute"
 * wording. The button's accessible name still comes entirely from its own
 * unchanged `aria-label`, so the icon/text never duplicates it.
 *
 * A second human re-test then found two further presentation issues with
 * that first pass, both fixed here. **(1) Vertical alignment:** a flex row
 * with `items-end`/`items-center` aligns siblings against the *entire*
 * Volume column (label + slider stacked), not the slider's own line, so
 * Play/Pause and Mute/Unmute still read as sitting above the track. Fixed
 * by replacing the flex row with an explicit 3-column, 2-row CSS Grid
 * (`grid-cols-[auto_1fr_auto]`) — row 1 holds only the "Volume" label
 * (column 2), row 2 holds Play/Pause, the slider, and Mute/Unmute
 * (columns 1-3) — so `items-center` centers Play/Pause and Mute/Unmute
 * against the slider's own row exclusively, independent of the label
 * row above it; the label stays visually and structurally directly above
 * the slider, so the Phase 8B Volume-vs-progress fix is untouched. **(2)
 * Slider width shift:** "Mute" and "Unmute" are different lengths, so the
 * Mute button's natural width — and therefore the slider's available
 * width in the `1fr` middle column — used to shift when toggling mute.
 * Fixed with a standard CSS-only stable-width technique, no JS
 * measurement and no hardcoded pixel value: both words are rendered
 * stacked in the same single-cell grid cell (`col-start-1 row-start-1` on
 * both), with only the current word visible (`invisible` on the other,
 * which still reserves its layout space) — so the button's own intrinsic
 * width is always the wider of the two words, constant in both states,
 * and the slider's width never changes when muting/unmuting.
 */
export function AmbientPlayerControls({ status, volume, muted, onPlay, onPause, onChangeVolume, onChangeMuted }: AmbientPlayerControlsProps) {
  const isPlaying = status === "playing";
  const isInterrupted = status === "interrupted";

  return (
    <div className="mt-6 flex flex-col gap-4 rounded-lg border border-border bg-surface p-4">
      <div className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1">
        <button
          type="button"
          disabled={isInterrupted}
          aria-label={isPlaying ? "Pause ambient sound" : "Play ambient sound"}
          onClick={isPlaying ? onPause : onPlay}
          className="col-start-1 row-start-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-foreground transition-colors duration-150 hover:border-accent/40 disabled:pointer-events-none disabled:opacity-50"
        >
          {isPlaying ? <Pause className="h-4 w-4" aria-hidden="true" /> : <Play className="h-4 w-4" aria-hidden="true" />}
        </button>

        <label htmlFor="ambient-volume" className="col-start-2 row-start-1 text-xs font-medium uppercase tracking-wide text-foreground-muted">
          Volume
        </label>
        <input
          id="ambient-volume"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={volume}
          onChange={(event) => onChangeVolume(Number(event.target.value))}
          aria-valuetext={`${Math.round(volume * 100)} percent`}
          className="col-start-2 row-start-2 w-full min-w-0 accent-accent"
        />

        <button
          type="button"
          aria-pressed={muted}
          aria-label={muted ? "Unmute ambient sound" : "Mute ambient sound"}
          onClick={() => onChangeMuted(!muted)}
          className="col-start-3 row-start-2 flex shrink-0 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:text-foreground"
        >
          {muted ? <VolumeX className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />}
          <span className="grid">
            <span className={`col-start-1 row-start-1 ${muted ? "" : "invisible"}`}>Unmute</span>
            <span className={`col-start-1 row-start-1 ${muted ? "invisible" : ""}`}>Mute</span>
          </span>
        </button>
      </div>

      {isInterrupted && <p className="text-xs text-foreground-muted">Paused for alarm — Ambient resumes once it&apos;s dismissed.</p>}
    </div>
  );
}
