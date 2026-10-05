import { describe, expect, it } from "vitest";
import {
  INITIAL_AMBIENT_PLAYBACK_STATE,
  beginAmbientInterruption,
  clampAmbientVolume,
  endAmbientInterruption,
  pauseAmbientSound,
  playAmbientSound,
  resolveEffectiveVolume,
  selectAmbientSound,
  setAmbientMuted,
  setAmbientVolume,
  type AmbientPlaybackState,
} from "./ambient-playback";

describe("INITIAL_AMBIENT_PLAYBACK_STATE", () => {
  it("starts idle with nothing selected", () => {
    expect(INITIAL_AMBIENT_PLAYBACK_STATE.status).toBe("idle");
    expect(INITIAL_AMBIENT_PLAYBACK_STATE.selectedSoundId).toBeNull();
    expect(INITIAL_AMBIENT_PLAYBACK_STATE.muted).toBe(false);
  });
});

describe("selectAmbientSound", () => {
  it("sets the selection from idle", () => {
    const next = selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain");
    expect(next.selectedSoundId).toBe("rain");
    expect(next.status).toBe("idle");
  });

  it("replaces the previous selection — never both at once", () => {
    const withRain = selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain");
    const withWind = selectAmbientSound(withRain, "wind");
    expect(withWind.selectedSoundId).toBe("wind");
  });

  it("switching the selection while playing stays playing, switching only which one sound is active", () => {
    const playingRain = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    expect(playingRain.status).toBe("playing");

    const switchedToWind = selectAmbientSound(playingRain, "wind");
    expect(switchedToWind.selectedSoundId).toBe("wind");
    expect(switchedToWind.status).toBe("playing");
  });

  it("is a no-op when reselecting the already-selected sound", () => {
    const withRain = selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain");
    expect(selectAmbientSound(withRain, "rain")).toBe(withRain);
  });
});

describe("playAmbientSound", () => {
  it("does nothing without a selection", () => {
    expect(playAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE)).toBe(INITIAL_AMBIENT_PLAYBACK_STATE);
  });

  it("transitions idle -> playing once a sound is selected", () => {
    const selected = selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "breeze");
    expect(playAmbientSound(selected).status).toBe("playing");
  });

  it("transitions paused -> playing (resume)", () => {
    const selected = selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "wind");
    const paused = pauseAmbientSound(playAmbientSound(selected));
    expect(paused.status).toBe("paused");
    expect(playAmbientSound(paused).status).toBe("playing");
  });

  it("is a no-op when already playing", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    expect(playAmbientSound(playing)).toBe(playing);
  });

  it("Phase 8D: is a no-op while interrupted — Play must never override an active Alarm", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    const interrupted = beginAmbientInterruption(playing);
    expect(interrupted.status).toBe("interrupted");
    expect(playAmbientSound(interrupted)).toBe(interrupted);
  });
});

describe("pauseAmbientSound", () => {
  it("transitions playing -> paused", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    expect(pauseAmbientSound(playing).status).toBe("paused");
  });

  it("is a no-op from idle", () => {
    expect(pauseAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE)).toBe(INITIAL_AMBIENT_PLAYBACK_STATE);
  });

  it("is a no-op when already paused", () => {
    const paused = pauseAmbientSound(playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain")));
    expect(pauseAmbientSound(paused)).toBe(paused);
  });
});

describe("clampAmbientVolume", () => {
  it("clamps below 0 up to 0", () => {
    expect(clampAmbientVolume(-0.5)).toBe(0);
  });

  it("clamps above 1 down to 1", () => {
    expect(clampAmbientVolume(1.5)).toBe(1);
  });

  it("passes an in-range value through unchanged", () => {
    expect(clampAmbientVolume(0.42)).toBe(0.42);
  });

  it("treats NaN as silence rather than throwing", () => {
    expect(clampAmbientVolume(Number.NaN)).toBe(0);
  });
});

describe("setAmbientVolume", () => {
  it("stores a clamped volume", () => {
    expect(setAmbientVolume(INITIAL_AMBIENT_PLAYBACK_STATE, 2).volume).toBe(1);
  });
});

describe("mute preserves the underlying volume (resolveEffectiveVolume)", () => {
  it("effective volume follows the stored volume while unmuted", () => {
    const withVolume = setAmbientVolume(INITIAL_AMBIENT_PLAYBACK_STATE, 0.6);
    expect(resolveEffectiveVolume(withVolume)).toBe(0.6);
  });

  it("muting silences output without changing the stored volume", () => {
    const withVolume = setAmbientVolume(INITIAL_AMBIENT_PLAYBACK_STATE, 0.6);
    const muted = setAmbientMuted(withVolume, true);
    expect(muted.volume).toBe(0.6);
    expect(resolveEffectiveVolume(muted)).toBe(0);
  });

  it("unmuting restores exactly the prior volume, not a default", () => {
    const withVolume = setAmbientVolume(INITIAL_AMBIENT_PLAYBACK_STATE, 0.6);
    const muted = setAmbientMuted(withVolume, true);
    const unmuted = setAmbientMuted(muted, false);
    expect(unmuted.volume).toBe(0.6);
    expect(resolveEffectiveVolume(unmuted)).toBe(0.6);
  });

  it("is a no-op when setting the same muted value", () => {
    const muted = setAmbientMuted(INITIAL_AMBIENT_PLAYBACK_STATE, false);
    expect(muted).toBe(INITIAL_AMBIENT_PLAYBACK_STATE);
  });
});

describe("Alarm interruption/resume contract (architecture only — not wired to Alarm in Phase 8A)", () => {
  it("playing -> interrupted when an interruption begins", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    expect(beginAmbientInterruption(playing).status).toBe("interrupted");
  });

  it("interrupted -> playing when the interruption ends (automatic resume)", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    const interrupted = beginAmbientInterruption(playing);
    expect(endAmbientInterruption(interrupted).status).toBe("playing");
  });

  it("a sound the user had already paused has no side effect from an interruption, and does not resume", () => {
    const paused = pauseAmbientSound(playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain")));
    const afterBegin = beginAmbientInterruption(paused);
    expect(afterBegin.status).toBe("paused");
    expect(afterBegin).toBe(paused);

    const afterEnd = endAmbientInterruption(afterBegin);
    expect(afterEnd.status).toBe("paused");
    expect(afterEnd).toBe(afterBegin);
  });

  it("idle (no ambient active) has no side effect from an interruption", () => {
    expect(beginAmbientInterruption(INITIAL_AMBIENT_PLAYBACK_STATE)).toBe(INITIAL_AMBIENT_PLAYBACK_STATE);
    expect(endAmbientInterruption(INITIAL_AMBIENT_PLAYBACK_STATE)).toBe(INITIAL_AMBIENT_PLAYBACK_STATE);
  });

  it("ending an interruption that never began is a no-op", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    expect(endAmbientInterruption(playing)).toBe(playing);
  });

  it("beginning an interruption twice stays interrupted (idempotent)", () => {
    const playing = playAmbientSound(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    const interrupted = beginAmbientInterruption(playing);
    const interruptedAgain = beginAmbientInterruption(interrupted);
    expect(interruptedAgain.status).toBe("interrupted");
    expect(interruptedAgain).toBe(interrupted);
  });
});

describe("immutability", () => {
  it("never mutates the input state object, even along the real transition paths", () => {
    const selected: AmbientPlaybackState = Object.freeze(selectAmbientSound(INITIAL_AMBIENT_PLAYBACK_STATE, "rain"));
    expect(() => playAmbientSound(selected)).not.toThrow();

    const playing: AmbientPlaybackState = Object.freeze(playAmbientSound(selected));
    expect(() => pauseAmbientSound(playing)).not.toThrow();
    expect(() => beginAmbientInterruption(playing)).not.toThrow();
    expect(() => setAmbientVolume(playing, 0.9)).not.toThrow();
    expect(() => setAmbientMuted(playing, true)).not.toThrow();
  });
});
