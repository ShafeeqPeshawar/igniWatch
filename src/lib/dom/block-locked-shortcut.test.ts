import { describe, expect, it, vi } from "vitest";
import { blockLockedShortcut } from "./block-locked-shortcut";

const key = (code: string) => ({ code, preventDefault: vi.fn() });

describe("blockLockedShortcut", () => {
  it("lets every key through when unlocked", () => {
    const space = key("Space");
    expect(blockLockedShortcut(space, false)).toBe(false);
    expect(space.preventDefault).not.toHaveBeenCalled();
  });

  it("swallows Space while locked so it can't start/pause or scroll", () => {
    const space = key("Space");
    expect(blockLockedShortcut(space, true)).toBe(true);
    expect(space.preventDefault).toHaveBeenCalledOnce();
  });

  it("blocks the letter shortcuts (L, R, S) while locked without preventing their default", () => {
    for (const code of ["KeyL", "KeyR", "KeyS"]) {
      const letter = key(code);
      expect(blockLockedShortcut(letter, true)).toBe(true);
      expect(letter.preventDefault).not.toHaveBeenCalled();
    }
  });
});
