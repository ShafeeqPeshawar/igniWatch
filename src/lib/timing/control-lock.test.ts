import { describe, expect, it } from "vitest";
import { isControlLockActive, shouldReleaseControlLock } from "./control-lock";

describe("control lock rules", () => {
  it("is active only when requested while the timer is running", () => {
    expect(isControlLockActive(true, true)).toBe(true);
    expect(isControlLockActive(false, true)).toBe(false);
    expect(isControlLockActive(true, false)).toBe(false);
    expect(isControlLockActive(false, false)).toBe(false);
  });

  it("is released as soon as the timer stops running (finished, completed, awaiting the next phase)", () => {
    expect(shouldReleaseControlLock(true, false)).toBe(true);
  });

  it("is kept while the timer keeps running, and there is nothing to release when unlocked", () => {
    expect(shouldReleaseControlLock(true, true)).toBe(false);
    expect(shouldReleaseControlLock(false, false)).toBe(false);
    expect(shouldReleaseControlLock(false, true)).toBe(false);
  });
});
