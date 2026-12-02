import { describe, expect, it } from "vitest";
import { DEFAULT_TIMER_ACCENT, resolveStoredTimerAccent } from "./timer-accent";

describe("resolveStoredTimerAccent", () => {
  it("defaults to Ember when nothing is saved", () => {
    expect(DEFAULT_TIMER_ACCENT).toBe("ember");
    expect(resolveStoredTimerAccent(null, null)).toBe("ember");
  });

  it("uses a saved timer colour", () => {
    expect(resolveStoredTimerAccent("emerald", null)).toBe("emerald");
    expect(resolveStoredTimerAccent("precision-blue", null)).toBe("precision-blue");
    expect(resolveStoredTimerAccent("graphite", null)).toBe("graphite");
  });

  it("carries over the Stopwatch's saved analog accent until a timer colour is saved", () => {
    expect(resolveStoredTimerAccent(null, "emerald")).toBe("emerald");
    expect(resolveStoredTimerAccent(null, "graphite")).toBe("graphite");
  });

  it("lets a saved timer colour win over the old analog accent, including an explicit Ember", () => {
    expect(resolveStoredTimerAccent("precision-blue", "emerald")).toBe("precision-blue");
    expect(resolveStoredTimerAccent("ember", "emerald")).toBe("ember");
  });

  it("falls back to Ember for unrecognized values", () => {
    expect(resolveStoredTimerAccent("purple", null)).toBe("ember");
    expect(resolveStoredTimerAccent("", "emerald")).toBe("ember");
    expect(resolveStoredTimerAccent(null, "Emerald")).toBe("ember");
  });
});
