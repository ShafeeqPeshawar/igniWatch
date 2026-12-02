import { describe, expect, it } from "vitest";
import {
  addAnalyticsEvent,
  ANALYTICS_RETENTION_DAYS,
  createEmptyAnalyticsCounts,
  dayKeyFor,
  isLikelyBot,
  parseAnalyticsEvent,
  parseStoredAnalyticsCounts,
  recentDayKeys,
  resolveAnalyticsTimeZone,
  shiftDayKey,
  summarizeAnalytics,
  type AnalyticsCounts,
} from "./analytics-model";

describe("parseAnalyticsEvent", () => {
  it("accepts exactly { tool, kind } for the three tools and two kinds", () => {
    expect(parseAnalyticsEvent({ tool: "stopwatch", kind: "visit" })).toEqual({ tool: "stopwatch", kind: "visit" });
    expect(parseAnalyticsEvent({ tool: "countdown", kind: "start" })).toEqual({ tool: "countdown", kind: "start" });
    expect(parseAnalyticsEvent({ tool: "pomodoro", kind: "start" })).toEqual({ tool: "pomodoro", kind: "start" });
  });

  it.each([
    null,
    "visit",
    [],
    {},
    { tool: "world-clock", kind: "visit" },
    { tool: "stopwatch", kind: "lap" },
    { tool: "stopwatch" },
    // Extra fields (an id, an address, a location...) are refused outright, never stored.
    { tool: "stopwatch", kind: "visit", visitorId: "abc" },
    { tool: "stopwatch", kind: "visit", ip: "203.0.113.9" },
  ])("rejects %j", (value) => {
    expect(parseAnalyticsEvent(value)).toBeNull();
  });
});

describe("day keys", () => {
  const instant = Date.UTC(2026, 11, 2, 23, 30); // 2026-12-02 23:30 UTC

  it("buckets by calendar day in the configured time zone", () => {
    expect(dayKeyFor(instant, "UTC")).toBe("2026-12-02");
    expect(dayKeyFor(instant, "Asia/Karachi")).toBe("2026-12-03"); // UTC+5
    expect(dayKeyFor(instant, "America/New_York")).toBe("2026-12-02");
  });

  it("shifts across month and year boundaries", () => {
    expect(shiftDayKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDayKey("2027-01-01", -1)).toBe("2026-12-31");
    expect(shiftDayKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(recentDayKeys("2026-12-02", 3)).toEqual(["2026-12-02", "2026-12-01", "2026-11-30"]);
  });

  it("falls back to UTC for a missing or unknown time zone", () => {
    expect(resolveAnalyticsTimeZone(undefined)).toBe("UTC");
    expect(resolveAnalyticsTimeZone("Not/AZone")).toBe("UTC");
    expect(resolveAnalyticsTimeZone(" Europe/London ")).toBe("Europe/London");
  });
});

describe("addAnalyticsEvent", () => {
  it("increments one counter without mutating the input", () => {
    const empty = createEmptyAnalyticsCounts();
    const once = addAnalyticsEvent(empty, "2026-12-02", { tool: "stopwatch", kind: "visit" });
    const twice = addAnalyticsEvent(once, "2026-12-02", { tool: "stopwatch", kind: "start" });
    expect(empty.days).toEqual({});
    expect(once.days["2026-12-02"].stopwatch).toEqual({ visits: 1, starts: 0 });
    expect(twice.days["2026-12-02"]).toEqual({
      stopwatch: { visits: 1, starts: 1 },
      countdown: { visits: 0, starts: 0 },
      pomodoro: { visits: 0, starts: 0 },
    });
  });

  it("drops days older than the retention window", () => {
    let counts = addAnalyticsEvent(createEmptyAnalyticsCounts(), "2025-01-01", { tool: "pomodoro", kind: "visit" });
    const today = shiftDayKey("2025-01-01", ANALYTICS_RETENTION_DAYS);
    counts = addAnalyticsEvent(counts, shiftDayKey(today, -(ANALYTICS_RETENTION_DAYS - 1)), { tool: "pomodoro", kind: "visit" });
    expect(Object.keys(counts.days)).toHaveLength(2);
    counts = addAnalyticsEvent(counts, today, { tool: "pomodoro", kind: "visit" });
    expect(Object.keys(counts.days)).not.toContain("2025-01-01");
    expect(Object.keys(counts.days)).toHaveLength(2);
  });
});

describe("summarizeAnalytics", () => {
  const now = Date.UTC(2026, 11, 2, 12);
  function counts(entries: [string, "stopwatch" | "countdown" | "pomodoro", "visit" | "start", number][]): AnalyticsCounts {
    let result = createEmptyAnalyticsCounts();
    for (const [day, tool, kind, times] of entries) {
      for (let i = 0; i < times; i++) result = addAnalyticsEvent(result, day, { tool, kind });
    }
    return result;
  }

  it("totals today, the last 7 days and the last 30 days (each including today)", () => {
    const summary = summarizeAnalytics(
      counts([
        ["2026-12-02", "stopwatch", "visit", 3], // today
        ["2026-12-02", "stopwatch", "start", 1],
        ["2026-11-26", "stopwatch", "visit", 2], // 6 days ago: inside 7
        ["2026-11-25", "stopwatch", "visit", 5], // 7 days ago: outside 7, inside 30
        ["2026-11-03", "stopwatch", "visit", 7], // 29 days ago: inside 30
        ["2026-11-02", "stopwatch", "visit", 11], // 30 days ago: outside 30
        ["2026-12-01", "countdown", "start", 4],
        ["2026-11-20", "pomodoro", "visit", 1],
      ]),
      now,
      "UTC",
    );
    const stopwatch = summary.tools.find((t) => t.tool === "stopwatch")!;
    expect(stopwatch.visits).toEqual({ today: 3, last7Days: 5, last30Days: 17 });
    expect(stopwatch.starts).toEqual({ today: 1, last7Days: 1, last30Days: 1 });
    expect(summary.tools.find((t) => t.tool === "countdown")!.starts).toEqual({ today: 0, last7Days: 4, last30Days: 4 });
    expect(summary.total.visits).toEqual({ today: 3, last7Days: 5, last30Days: 18 });
    expect(summary.total.starts).toEqual({ today: 1, last7Days: 5, last30Days: 5 });
    expect(summary.today).toBe("2026-12-02");
    expect(summary.daily).toHaveLength(30);
    expect(summary.daily[0].day).toBe("2026-12-02");
    expect(summary.daily[29].day).toBe("2026-11-03");
    expect(summary.daily[1].counts.countdown.starts).toBe(4);
  });

  it("is all zeros with no data", () => {
    const summary = summarizeAnalytics(createEmptyAnalyticsCounts(), now, "UTC");
    expect(summary.total.visits).toEqual({ today: 0, last7Days: 0, last30Days: 0 });
    expect(summary.tools.map((t) => t.label)).toEqual(["Stopwatch", "Countdown Timer", "Pomodoro Timer"]);
  });
});

describe("parseStoredAnalyticsCounts", () => {
  it("round-trips a valid document", () => {
    const counts = addAnalyticsEvent(createEmptyAnalyticsCounts(), "2026-12-02", { tool: "countdown", kind: "start" });
    expect(parseStoredAnalyticsCounts(JSON.parse(JSON.stringify(counts)))).toEqual(counts);
  });

  it("rejects a wrong shape and drops bad days and values", () => {
    expect(parseStoredAnalyticsCounts(null)).toBeNull();
    expect(parseStoredAnalyticsCounts({ version: 2, days: {} })).toBeNull();
    const parsed = parseStoredAnalyticsCounts({
      version: 1,
      days: { "not-a-day": {}, "2026-12-02": { stopwatch: { visits: -1, starts: 2 }, extra: { visits: 9 } } },
    });
    expect(Object.keys(parsed!.days)).toEqual(["2026-12-02"]);
    expect(parsed!.days["2026-12-02"].stopwatch).toEqual({ visits: 0, starts: 2 });
  });
});

describe("isLikelyBot", () => {
  it("flags crawlers, headless browsers, scripts and missing user agents", () => {
    for (const ua of [
      null,
      "",
      "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
      "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36",
      "curl/8.4.0",
      "python-requests/2.31",
    ]) {
      expect(isLikelyBot(ua)).toBe(true);
    }
  });

  it("lets ordinary browsers through", () => {
    expect(isLikelyBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe(false);
    expect(isLikelyBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});
