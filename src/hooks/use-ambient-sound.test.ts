import { afterEach, describe, expect, it, vi } from "vitest";

// `use-ambient-sound.ts` holds module-level singleton state (the live
// status, the lazily-created playback session, and the persisted-
// preferences cache) by design — see that module's own doc comment —
// so each test needs a genuinely fresh module instance:
// `vi.resetModules()` + a dynamic `import()` per test, exactly the
// precedent `use-alarm-audio-bridge.test.ts` already established for
// the same reason. `useAmbientSound` itself (the React hook) is
// deliberately not exercised here — this codebase has no component-
// testing dependency (see CLAUDE.md); only the plain, framework-
// independent exports are unit-tested directly.

type FakeAudioInstance = {
  src: string;
  loop: boolean;
  volume: number;
  muted: boolean;
  paused: boolean;
  playCallCount: number;
  pauseCallCount: number;
  play: () => Promise<void>;
  pause: () => void;
};

function stubAmbientEnvironment() {
  let constructedCount = 0;
  const instances: FakeAudioInstance[] = [];

  class FakeAudio implements FakeAudioInstance {
    src = "";
    loop = false;
    volume = 1;
    muted = false;
    paused = true;
    playCallCount = 0;
    pauseCallCount = 0;
    constructor() {
      constructedCount++;
      instances.push(this);
    }
    play() {
      this.paused = false;
      this.playCallCount++;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.pauseCallCount++;
    }
  }

  const backingStore = new Map<string, string>();
  const fakeLocalStorage = {
    getItem: (key: string) => (backingStore.has(key) ? backingStore.get(key)! : null),
    setItem: (key: string, value: string) => {
      backingStore.set(key, value);
    },
    removeItem: (key: string) => {
      backingStore.delete(key);
    },
  };

  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("window", { localStorage: fakeLocalStorage });

  return {
    getConstructedCount: () => constructedCount,
    getInstances: () => instances,
    getLatestInstance: () => instances[instances.length - 1],
    getStoredRaw: () => backingStore.get("igniwatch-ambient-preferences") ?? null,
    setStoredRaw: (value: string) => backingStore.set("igniwatch-ambient-preferences", value),
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("persistence — selected sound / volume / mute", () => {
  it("defaults to no sound selected, default volume, unmuted when nothing is stored", async () => {
    stubAmbientEnvironment();
    const { getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");
    expect(getAmbientPreferencesSnapshot()).toEqual({ soundId: null, volume: 0.6, muted: false });
  });

  it("selecting a sound persists it", async () => {
    const env = stubAmbientEnvironment();
    const { selectSound, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    selectSound("wind");

    expect(getAmbientPreferencesSnapshot().soundId).toBe("wind");
    expect(env.getStoredRaw()).toContain("wind");
  });

  it("setting volume persists it, clamped", async () => {
    stubAmbientEnvironment();
    const { setVolume, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    setVolume(0.35);
    expect(getAmbientPreferencesSnapshot().volume).toBe(0.35);

    setVolume(5);
    expect(getAmbientPreferencesSnapshot().volume).toBe(1);
  });

  it("setting mute persists it without touching the stored volume", async () => {
    stubAmbientEnvironment();
    const { setVolume, setMuted, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    setVolume(0.35);
    setMuted(true);

    expect(getAmbientPreferencesSnapshot()).toEqual({ soundId: null, volume: 0.35, muted: true });
  });

  it("unmuting preserves the volume set while muted", async () => {
    stubAmbientEnvironment();
    const { setVolume, setMuted, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    setVolume(0.35);
    setMuted(true);
    setVolume(0.8); // adjusting volume while muted must remain predictable
    setMuted(false);

    expect(getAmbientPreferencesSnapshot()).toEqual({ soundId: null, volume: 0.8, muted: false });
  });

  it("a valid previously-stored value restores on a fresh module load (simulated reload)", async () => {
    const env = stubAmbientEnvironment();
    env.setStoredRaw(JSON.stringify({ soundId: "breeze", volume: 0.42, muted: true }));

    const { getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");
    expect(getAmbientPreferencesSnapshot()).toEqual({ soundId: "breeze", volume: 0.42, muted: true });
  });

  it("a malformed stored value safely falls back to defaults", async () => {
    const env = stubAmbientEnvironment();
    env.setStoredRaw("not valid json{{{");

    const { getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");
    expect(getAmbientPreferencesSnapshot()).toEqual({ soundId: null, volume: 0.6, muted: false });
  });

  it("an unknown stored sound id safely falls back to no selection", async () => {
    const env = stubAmbientEnvironment();
    env.setStoredRaw(JSON.stringify({ soundId: "ocean", volume: 0.5, muted: false }));

    const { getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");
    expect(getAmbientPreferencesSnapshot().soundId).toBeNull();
  });

  it("a storage exception on read never crashes the module", async () => {
    vi.stubGlobal("Audio", class {} as unknown as typeof Audio);
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => {
          throw new Error("storage unavailable");
        },
        setItem: () => {
          throw new Error("storage unavailable");
        },
      },
    });

    const { getAmbientPreferencesSnapshot, setVolume } = await import("./use-ambient-sound");
    expect(() => getAmbientPreferencesSnapshot()).not.toThrow();
    expect(() => setVolume(0.5)).not.toThrow();
  });
});

describe("non-persisted playback status", () => {
  it("starts idle on a fresh module load", async () => {
    stubAmbientEnvironment();
    const { getLiveStatusSnapshot } = await import("./use-ambient-sound");
    expect(getLiveStatusSnapshot()).toBe("idle");
  });

  it("play() does not write anything into the persisted preferences", async () => {
    const env = stubAmbientEnvironment();
    const { selectSound, play, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    selectSound("rain");
    const rawAfterSelect = env.getStoredRaw();
    play();

    expect(env.getStoredRaw()).toBe(rawAfterSelect); // no additional persisted write from play()
    expect(getAmbientPreferencesSnapshot().soundId).toBe("rain"); // selection itself is unaffected
    expect(JSON.parse(env.getStoredRaw() as string)).not.toHaveProperty("status");
  });

  it("pause() does not persist anything either", async () => {
    const env = stubAmbientEnvironment();
    const { selectSound, play, pause } = await import("./use-ambient-sound");

    selectSound("rain");
    play();
    const rawAfterPlay = env.getStoredRaw();
    pause();

    expect(env.getStoredRaw()).toBe(rawAfterPlay);
  });

  it("a fresh module load after simulated reload always starts idle, even if a sound was selected", async () => {
    const env = stubAmbientEnvironment();
    const first = await import("./use-ambient-sound");
    first.selectSound("wind");
    first.play();
    expect(first.getLiveStatusSnapshot()).toBe("playing");

    // Simulate a hard reload: fresh module graph, same backing storage.
    vi.resetModules();
    stubAmbientEnvironmentReusing(env);
    const second = await import("./use-ambient-sound");

    expect(second.getLiveStatusSnapshot()).toBe("idle");
    expect(second.getAmbientPreferencesSnapshot().soundId).toBe("wind"); // preference survived
  });
});

function stubAmbientEnvironmentReusing(env: ReturnType<typeof stubAmbientEnvironment>) {
  class FakeAudio implements FakeAudioInstance {
    src = "";
    loop = false;
    volume = 1;
    muted = false;
    paused = true;
    playCallCount = 0;
    pauseCallCount = 0;
    play() {
      this.paused = false;
      this.playCallCount++;
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
      this.pauseCallCount++;
    }
  }
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => (key === "igniwatch-ambient-preferences" ? env.getStoredRaw() : null),
      setItem: (key: string, value: string) => {
        if (key === "igniwatch-ambient-preferences") env.setStoredRaw(value);
      },
      removeItem: () => {},
    },
  });
}

describe("single global owner / no duplicate playback", () => {
  it("constructs the underlying Audio element at most once across play/pause/switch", async () => {
    const env = stubAmbientEnvironment();
    const { selectSound, play, pause } = await import("./use-ambient-sound");

    selectSound("rain");
    play();
    pause();
    play();
    selectSound("wind");

    expect(env.getConstructedCount()).toBe(1);
  });

  it("switching sound while playing stops the previous source and starts the new one on the same element", async () => {
    const env = stubAmbientEnvironment();
    const { selectSound, play } = await import("./use-ambient-sound");

    selectSound("rain");
    play();
    expect(env.getLatestInstance().src).toBe("/audio/ambient/rain.mp3");

    selectSound("wind");
    expect(env.getConstructedCount()).toBe(1); // same element reused
    expect(env.getLatestInstance().src).toBe("/audio/ambient/wind.mp3");
  });

  it("reading the live snapshot again ('reconnecting') reflects the current state without restarting playback", async () => {
    const env = stubAmbientEnvironment();
    const { selectSound, play, getLiveStatusSnapshot, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    selectSound("breeze");
    play();
    const playCallsBeforeReconnect = env.getLatestInstance().playCallCount;

    // "Reconnecting" is simply reading the shared snapshots again — there is
    // no separate owner to reconnect to, by construction.
    expect(getLiveStatusSnapshot()).toBe("playing");
    expect(getAmbientPreferencesSnapshot().soundId).toBe("breeze");
    expect(env.getConstructedCount()).toBe(1);
    expect(env.getLatestInstance().playCallCount).toBe(playCallsBeforeReconnect);
  });

  it("a live paused state is accurately reflected without being persisted", async () => {
    stubAmbientEnvironment();
    const { selectSound, play, pause, getLiveStatusSnapshot, getAmbientPreferencesSnapshot } = await import("./use-ambient-sound");

    selectSound("rain");
    play();
    pause();

    expect(getLiveStatusSnapshot()).toBe("paused");
    expect(getAmbientPreferencesSnapshot().soundId).toBe("rain");
  });
});

describe("sound switching and selection semantics", () => {
  it("selecting a sound while idle does not start playback", async () => {
    stubAmbientEnvironment();
    const { selectSound, getLiveStatusSnapshot } = await import("./use-ambient-sound");

    selectSound("rain");

    expect(getLiveStatusSnapshot()).toBe("idle");
  });
});
