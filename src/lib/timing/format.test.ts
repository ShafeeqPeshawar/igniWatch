import { describe, expect, it } from "vitest";
import { formatCountdownTime, formatDurationForAnnouncement, formatStopwatchTime } from "./format";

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

describe("formatCountdownTime", () => {
  it("formats zero as 00:00", () => {
    expect(formatCountdownTime(0, false)).toBe("00:00");
  });

  it("rounds up to the nearest second, never reading 0:00 before it actually completes", () => {
    expect(formatCountdownTime(999, false)).toBe("00:01");
    expect(formatCountdownTime(1, false)).toBe("00:01");
  });

  it("formats minutes and seconds without hours when showHours is false", () => {
    expect(formatCountdownTime(65_000, false)).toBe("01:05");
  });

  it("formats with hours when showHours is true, even if the value itself has none", () => {
    expect(formatCountdownTime(65_000, true)).toBe("0:01:05");
  });

  it("keeps a stable H:MM:SS shape as remaining time drops back under an hour", () => {
    const oneHourFiveMin = 65 * 60_000;
    expect(formatCountdownTime(oneHourFiveMin, true)).toBe("1:05:00");
    // Same call site, same showHours — this is what a running countdown
    // does every tick as it counts down past the 1-hour mark.
    expect(formatCountdownTime(59 * 60_000, true)).toBe("0:59:00");
  });

  it("never displays negative remaining time", () => {
    expect(formatCountdownTime(-5000, false)).toBe("00:00");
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
