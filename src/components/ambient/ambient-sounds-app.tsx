"use client";

import { useAmbientSound } from "@/hooks/use-ambient-sound";
import { AmbientSoundSelector } from "./ambient-sound-selector";
import { AmbientPlayerControls } from "./ambient-player-controls";

// Phase 8A — a deliberately limited route shell. Sound selection is real
// and tested (`use-ambient-sound.ts`/`lib/audio/ambient-playback.ts`);
// Play/Pause/volume/mute are wired to the same real state but rendered
// `disabled`, since no audio asset exists yet — see
// docs/ARCHITECTURE.md, "Phase 8A," for why this is the honest shape
// rather than a temporary placeholder to be rewritten in Phase 8B.
export function AmbientSoundsApp() {
  const ambient = useAmbientSound();

  return (
    <section
      aria-label="Ambient Sounds"
      className="relative mx-auto flex w-full max-w-3xl flex-col items-center px-6 pb-10 pt-12 sm:pb-12 sm:pt-16"
    >
      <h1 className="text-sm font-medium uppercase tracking-wide text-accent">Ambient Sounds</h1>

      <p className="mt-4 max-w-xl text-center text-sm text-foreground-muted">
        Calming background sounds for focus or break sessions. Choose a sound below — playback arrives in a future
        update.
      </p>

      <div className="mt-8 w-full">
        <AmbientSoundSelector value={ambient.selectedSoundId} onChange={ambient.selectSound} />

        <AmbientPlayerControls
          disabled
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
