"use client";

import { useAmbientSound } from "@/hooks/use-ambient-sound";
import { AmbientSoundSelector } from "./ambient-sound-selector";
import { AmbientPlayerControls } from "./ambient-player-controls";

// Phase 8A/8B — sound selection and the real Play/Pause/volume/mute
// playback engine behind it (`use-ambient-sound.ts`,
// `lib/audio/ambient-player.ts`) are both real and tested since the
// start of Phase 8B. The player controls were rendered `disabled`
// while no audio asset existed at the catalogue's assetPaths; now that
// the three product-owner-supplied local MP3s are in place (see
// docs/ARCHITECTURE.md, "Phase 8B"), the controls are live.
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
          disabled={false}
          isPlaying={ambient.status === "playing"}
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
