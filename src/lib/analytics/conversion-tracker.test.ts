import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CONVERSION_SETTLE_MS, conversionSignature, createConversionTracker } from "./conversion-tracker";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup() {
  const onComplete = vi.fn();
  const tracker = createConversionTracker({ onComplete });
  return { tracker, onComplete };
}

describe("conversionSignature", () => {
  it("needs a resolved instant and at least one target", () => {
    expect(conversionSignature("Asia/Karachi", 1_800_000_000_000, 2)).toBe("Asia/Karachi|1800000000000");
    expect(conversionSignature("Asia/Karachi", null, 2)).toBeNull();
    expect(conversionSignature("Asia/Karachi", 1_800_000_000_000, 0)).toBeNull();
  });
});

describe("createConversionTracker", () => {
  it("never counts the default conversion shown on page load", () => {
    const { tracker, onComplete } = setup();
    tracker.update("UTC|1");
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS * 5);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("counts once after an edit settles, however many re-renders happen", () => {
    const { tracker, onComplete } = setup();
    tracker.update("UTC|1");
    tracker.markUserEdit();
    tracker.update("UTC|2");
    for (let i = 0; i < 20; i++) tracker.update("UTC|2"); // re-renders with the same result
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS - 1);
    expect(onComplete).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onComplete).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS * 3);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("does not count intermediate edits (typing 1 → 12 → 12:3 → 12:30 quickly counts once)", () => {
    const { tracker, onComplete } = setup();
    tracker.update("UTC|0");
    for (const sig of ["UTC|1", "UTC|12", null, "UTC|1230"]) {
      tracker.markUserEdit();
      tracker.update(sig);
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("does not count an incomplete or unresolved result", () => {
    const { tracker, onComplete } = setup();
    tracker.markUserEdit();
    tracker.update(null); // e.g. hour cleared, or an ambiguous time not yet chosen
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS * 2);
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("counts each distinct settled conversion, but not a repeat of the last one", () => {
    const { tracker, onComplete } = setup();
    tracker.update("UTC|1");
    tracker.markUserEdit();
    tracker.update("UTC|2");
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS);
    tracker.markUserEdit();
    tracker.update("Asia/Karachi|2");
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS);
    tracker.markUserEdit(); // e.g. reordering targets: same signature
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS);
    expect(onComplete).toHaveBeenCalledTimes(2);
  });

  it("an edit that keeps the default result (e.g. adding a target) counts once after settling", () => {
    const { tracker, onComplete } = setup();
    tracker.update("UTC|1");
    tracker.markUserEdit();
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS);
    expect(onComplete).toHaveBeenCalledTimes(1);
  });

  it("dispose cancels a pending count", () => {
    const { tracker, onComplete } = setup();
    tracker.markUserEdit();
    tracker.update("UTC|5");
    tracker.dispose();
    vi.advanceTimersByTime(CONVERSION_SETTLE_MS * 2);
    expect(onComplete).not.toHaveBeenCalled();
  });
});
