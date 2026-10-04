import { describe, expect, it, vi } from "vitest";
import { createAmbientAudioSession, type AmbientAudioElementLike } from "./ambient-player";
import { AMBIENT_SOUNDS } from "./ambient-sounds";

function createFakeElement(): AmbientAudioElementLike {
  return {
    src: "",
    loop: false,
    volume: 1,
    muted: false,
    play: vi.fn(),
    pause: vi.fn(),
  };
}

describe("createAmbientAudioSession — source resolution", () => {
  it("resolves each sound's real catalogue asset path onto the element's src", () => {
    for (const sound of AMBIENT_SOUNDS) {
      const element = createFakeElement();
      const session = createAmbientAudioSession(() => element);
      session.play(sound.id);
      expect(element.src).toBe(sound.assetPath);
    }
  });
});

describe("createAmbientAudioSession — looping configuration", () => {
  it("configures the element to loop as soon as it's created", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    expect(element.loop).toBe(true);
  });
});

describe("createAmbientAudioSession — single playback ownership", () => {
  it("creates the underlying element at most once across repeated play calls", () => {
    const createElement = vi.fn(createFakeElement);
    const session = createAmbientAudioSession(createElement);
    session.play("rain");
    session.play("rain");
    session.play("wind");
    expect(createElement).toHaveBeenCalledTimes(1);
  });

  it("switching sounds reuses the same element rather than leaving the previous source active underneath", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    expect(element.src).toBe("/audio/ambient/rain.mp3");
    session.play("wind");
    expect(element.src).toBe("/audio/ambient/wind.mp3");
  });
});

describe("createAmbientAudioSession — play/pause/resume", () => {
  it("calls play() on the element", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    expect(element.play).toHaveBeenCalledTimes(1);
  });

  it("pause() calls the element's pause without touching its src", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    session.pause();
    expect(element.pause).toHaveBeenCalledTimes(1);
    expect(element.src).toBe("/audio/ambient/rain.mp3");
  });

  it("pause() before any element exists is a safe no-op", () => {
    const session = createAmbientAudioSession(createFakeElement);
    expect(() => session.pause()).not.toThrow();
  });

  it("resuming the same sound never reassigns src (so a real browser continues, not restarts)", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    const srcAfterFirstPlay = element.src;
    session.pause();
    session.play("rain");
    expect(element.src).toBe(srcAfterFirstPlay);
    expect(element.play).toHaveBeenCalledTimes(2);
  });

  it("repeated play() of the same sound without pausing never re-assigns src", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    session.play("rain");
    expect(element.src).toBe("/audio/ambient/rain.mp3");
    expect(element.play).toHaveBeenCalledTimes(2);
  });

  it("does not throw when the underlying play() call rejects", () => {
    const element = createFakeElement();
    element.play = vi.fn(() => Promise.reject(new Error("not supported")));
    const session = createAmbientAudioSession(() => element);
    expect(() => session.play("rain")).not.toThrow();
  });

  it("does not throw when the underlying play() call itself throws synchronously", () => {
    const element = createFakeElement();
    element.play = vi.fn(() => {
      throw new Error("blocked");
    });
    const session = createAmbientAudioSession(() => element);
    expect(() => session.play("rain")).not.toThrow();
  });
});

describe("createAmbientAudioSession — volume/mute", () => {
  it("applies volume immediately once an element exists", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    session.setVolume(0.3);
    expect(element.volume).toBe(0.3);
  });

  it("applies mute immediately once an element exists", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    session.setMuted(true);
    expect(element.muted).toBe(true);
  });

  it("remembers volume/mute set before any element exists, and applies them on creation", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.setVolume(0.42);
    session.setMuted(true);
    session.play("rain");
    expect(element.volume).toBe(0.42);
    expect(element.muted).toBe(true);
  });

  it("moving the volume slider while muted updates the stored volume without unmuting", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    session.setMuted(true);
    session.setVolume(0.8);
    expect(element.volume).toBe(0.8);
    expect(element.muted).toBe(true);
  });
});

describe("createAmbientAudioSession — cleanup", () => {
  it("dispose() pauses and clears the element", () => {
    const element = createFakeElement();
    const session = createAmbientAudioSession(() => element);
    session.play("rain");
    session.dispose();
    expect(element.pause).toHaveBeenCalledTimes(1);
    expect(element.src).toBe("");
  });

  it("dispose() before any element exists is a safe no-op", () => {
    const session = createAmbientAudioSession(createFakeElement);
    expect(() => session.dispose()).not.toThrow();
  });

  it("playing again after dispose() creates a fresh element (never reuses a disposed one)", () => {
    const createElement = vi.fn(createFakeElement);
    const session = createAmbientAudioSession(createElement);
    session.play("rain");
    session.dispose();
    session.play("wind");
    expect(createElement).toHaveBeenCalledTimes(2);
  });
});
