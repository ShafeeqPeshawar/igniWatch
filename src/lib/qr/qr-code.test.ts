import { describe, expect, it } from "vitest";
import {
  addEccAndInterleave,
  buildDataCodewords,
  encodeQrText,
  getByteModeCapacity,
  getFormatBits,
  qrToSvgPath,
  reedSolomonComputeDivisor,
  reedSolomonComputeRemainder,
} from "./qr-code";

describe("Reed–Solomon (reference vectors)", () => {
  it('matches ISO/IEC 18004 Annex I ("01234567", 1-M)', () => {
    const data = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(reedSolomonComputeRemainder(data, reedSolomonComputeDivisor(10))).toEqual([
      0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55,
    ]);
  });

  it('matches the widely used "HELLO WORLD" 1-M worked example', () => {
    const data = [0x20, 0x5b, 0x0b, 0x78, 0xd1, 0x72, 0xdc, 0x4d, 0x43, 0x40, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
    expect(reedSolomonComputeRemainder(data, reedSolomonComputeDivisor(10))).toEqual([
      0xc4, 0x23, 0x27, 0x77, 0xeb, 0xd7, 0xe7, 0xe2, 0x5d, 0x17,
    ]);
  });
});

describe("format information", () => {
  it.each([
    ["M", 0, "101010000010010"],
    ["M", 1, "101000100100101"],
    ["M", 2, "101111001111100"],
    ["M", 3, "101101101001011"],
    ["M", 4, "100010111111001"],
    ["M", 5, "100000011001110"],
    ["M", 6, "100111110010111"],
    ["M", 7, "100101010100000"],
    ["L", 0, "111011111000100"],
    ["L", 1, "111001011110011"],
  ] as const)("%s mask %i -> %s", (ecl, mask, expected) => {
    expect(getFormatBits(ecl, mask).toString(2).padStart(15, "0")).toBe(expected);
  });
});

describe("capacity (byte mode, ISO/IEC 18004 Table 7)", () => {
  it.each([
    [1, "M", 14],
    [2, "M", 26],
    [3, "M", 42],
    [4, "M", 62],
    [5, "M", 84],
    [6, "M", 106],
    [7, "M", 122],
    [8, "M", 152],
    [9, "M", 180],
    [10, "M", 213],
    [1, "L", 17],
    [1, "H", 7],
    [40, "L", 2953],
    [40, "M", 2331],
    [40, "Q", 1663],
    [40, "H", 1273],
  ] as const)("v%i-%s holds %i bytes", (version, ecl, bytes) => {
    expect(getByteModeCapacity(version, ecl)).toBe(bytes);
  });
});

describe("encodeQrText", () => {
  const url = "https://example.test/live/countdown/AAAAAAAAAAAAAAAAAAAAAA";

  it("picks the smallest version that fits and never goes below the requested level", () => {
    const qr = encodeQrText(url, "M");
    expect(qr.version).toBe(4); // 58 bytes: > 42 (v3-M), <= 62 (v4-M)
    expect(qr.size).toBe(33);
    expect(["M", "Q", "H"]).toContain(qr.errorCorrectionLevel);
  });

  it("boosts error correction when the same version allows it", () => {
    // 7 bytes fits v1 at every level up to H.
    expect(encodeQrText("ABCDEFG", "L").errorCorrectionLevel).toBe("H");
  });

  it("draws the three finder patterns, timing pattern, and dark module", () => {
    const { modules, size } = encodeQrText(url);
    const finderRow = [true, true, true, true, true, true, true];
    for (const [x, y] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
      expect(modules[y].slice(x, x + 7)).toEqual(finderRow);
      expect(modules[y + 6].slice(x, x + 7)).toEqual(finderRow);
      expect(modules[y + 2].slice(x, x + 7)).toEqual([true, false, true, true, true, false, true]);
    }
    for (let i = 8; i < size - 8; i++) expect(modules[6][i]).toBe(i % 2 === 0);
    expect(modules[size - 8][8]).toBe(true);
  });

  it("is deterministic", () => {
    expect(encodeQrText(url)).toEqual(encodeQrText(url));
  });

  it("interleaves data and ECC to exactly the raw codeword count (multi-block version)", () => {
    const data = buildDataCodewords(new Array(100).fill(0x41), 7, "M");
    expect(addEccAndInterleave(data, 7, "M")).toHaveLength(196);
  });

  it("rejects text beyond version 40", () => {
    expect(() => encodeQrText("x".repeat(3000), "L")).toThrow();
  });
});

describe("qrToSvgPath", () => {
  it("emits one rectangle per horizontal dark run, offset by the quiet zone", () => {
    const qr = { version: 1, size: 3, errorCorrectionLevel: "M" as const, mask: 0, modules: [[true, true, false], [false, false, false], [false, true, false]] };
    expect(qrToSvgPath(qr, 4)).toBe("M4 4h2v1h-2zM5 6h1v1h-1z");
  });
});
