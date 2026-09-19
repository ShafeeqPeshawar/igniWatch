import { describe, expect, it } from "vitest";
import { formatDurationForAnnouncement, formatStopwatchTime } from "./format";

describe("formatStopwatchTime", () => {
  it("formats zero", () => {
    expect(formatStopwatchTime(0)).toBe("00:00.00");
  });

  it("formats sub-minute durations", () => {
    expect(formatStopwatchTime(5430)).toBe("00:05.43");
  });

  it("formats minutes and seconds", () => {
    expect(formatStopwatchTime(75_250)).toBe("01:15.25");
  });

  it("rolls minutes correctly up to 59:59.99", () => {
    expect(formatStopwatchTime(59 * 60_000 + 59_000 + 990)).toBe("59:59.99");
  });

  it("switches to an hours format beyond 59 minutes, without breaking digit width mid-tick", () => {
    expect(formatStopwatchTime(60 * 60_000)).toBe("1:00:00.00");
    expect(formatStopwatchTime(2 * 60 * 60_000 + 3 * 60_000 + 4_000 + 50)).toBe("2:03:04.05");
  });
});

describe("formatDurationForAnnouncement", () => {
  it("announces zero as 0 seconds", () => {
    expect(formatDurationForAnnouncement(0)).toBe("0 seconds");
  });

  it("uses singular units where appropriate", () => {
    expect(formatDurationForAnnouncement(61_000)).toBe("1 minute 1 second");
  });

  it("omits zero-valued larger units", () => {
    expect(formatDurationForAnnouncement(3_600_000)).toBe("1 hour");
  });
});
