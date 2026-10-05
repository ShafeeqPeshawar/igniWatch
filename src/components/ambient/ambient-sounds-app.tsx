"use client";

import { useAmbientSound } from "@/hooks/use-ambient-sound";
import { AmbientSoundSelector } from "./ambient-sound-selector";
import { AmbientPlayerControls } from "./ambient-player-controls";

// Phase 8A-8D — sound selection and the real Play/Pause/volume/mute
// playback engine behind it are both real and tested. Since Phase 8C,
// `useAmbientSound()` (`use-ambient-sound.ts`) is a view onto a single
// module-level, application-wide Ambient runtime rather than this
// component's own state — this component owns no playback logic of
// its own, and nothing here changes when the user navigates to and
// from other igniWatch routes while a sound is playing. Since Phase
// 8D, `ambient.status` may also be `"interrupted"` (an active Alarm
// paused Ambient) — passed straight through to `AmbientPlayerControls`,
// which owns the "Paused for alarm" presentation. See
// docs/ARCHITECTURE.md, "Phase 8C"/"Phase 8D."
export function AmbientSoundsApp() {
  const ambient = useAmbientSound();

  return (
    <section
      aria-label="Ambient Sounds"
      className="relative mx-auto flex w-full max-w-3xl flex-col items-center px-6 pb-10 pt-12 sm:pb-12 sm:pt-16"
    >
      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Ambient Sounds</h1>

      <p className="mt-4 max-w-xl text-center text-sm text-foreground-muted">
        Calming background sounds for focus or break sessions. Choose a sound below, then press play.
      </p>

      <div className="mt-8 w-full">
        <AmbientSoundSelector value={ambient.selectedSoundId} onChange={ambient.selectSound} />

        <AmbientPlayerControls
          status={ambient.status}
          volume={ambient.volume}
          muted={ambient.muted}
          onPlay={ambient.play}
          onPause={ambient.pause}
          onChangeVolume={ambient.setVolume}
          onChangeMuted={ambient.setMuted}
        />
      </div>
    </section>
  );
}
