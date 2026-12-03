import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  addAnalyticsEvent,
  ANALYTICS_ACTION_LABELS,
  ANALYTICS_RETENTION_DAYS,
  ANALYTICS_TOOLS,
  countryLabel,
  createEmptyAnalyticsCounts,
  dayKeyFor,
  isLikelyBot,
  NOT_RECORDED_COUNTRY,
  parseAnalyticsEvent,
  parseStoredAnalyticsCounts,
  recentDayKeys,
  resolveAnalyticsTimeZone,
  shiftDayKey,
  summarizeAnalytics,
  UNKNOWN_COUNTRY,
  type AnalyticsCounts,
  type AnalyticsTool,
  type EventCountry,
} from "./analytics-model";

const fixture = (name: string) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", name), "utf8");
const NOW = Date.UTC(2026, 11, 3, 12);

describe("parseAnalyticsEvent", () => {
  it("accepts { tool, kind } for all seven tools", () => {
    for (const tool of ANALYTICS_TOOLS) {
      expect(parseAnalyticsEvent({ tool, kind: "visit" })).toEqual({ tool, kind: "visit" });
      expect(parseAnalyticsEvent({ tool, kind: "action" })).toEqual({ tool, kind: "action" });
    }
  });

  it("reads the first release's timer 'start' as an action (old cached pages), only for the three timers", () => {
    expect(parseAnalyticsEvent({ tool: "stopwatch", kind: "start" })).toEqual({ tool: "stopwatch", kind: "action" });
    expect(parseAnalyticsEvent({ tool: "pomodoro", kind: "start" })).toEqual({ tool: "pomodoro", kind: "action" });
    expect(parseAnalyticsEvent({ tool: "world-clock", kind: "start" })).toBeNull();
  });

  it.each([
    null,
    "visit",
    [],
    {},
    { tool: "settings", kind: "visit" },
    { tool: "stopwatch", kind: "lap" },
    { tool: "stopwatch" },
    // Extra fields (an id, an address, a country...) are refused outright, never stored.
    { tool: "stopwatch", kind: "visit", visitorId: "abc" },
    { tool: "stopwatch", kind: "visit", ip: "203.0.113.9" },
    { tool: "stopwatch", kind: "visit", country: "US" },
  ])("rejects %j", (value) => {
    expect(parseAnalyticsEvent(value)).toBeNull();
  });
});

describe("action labels", () => {
  it("name each tool's action clearly", () => {
    expect(ANALYTICS_ACTION_LABELS).toEqual({
      stopwatch: "Runs started",
      countdown: "Countdowns started",
      pomodoro: "Sessions started",
      "world-clock": "Cities added",
      "time-zone-converter": "Conversions completed",
      alarms: "Alarms saved",
      "ambient-sounds": "Sounds started",
    });
  });
});

describe("day keys", () => {
  const instant = Date.UTC(2026, 11, 2, 23, 30);

  it("buckets by calendar day in the configured time zone", () => {
    expect(dayKeyFor(instant, "UTC")).toBe("2026-12-02");
    expect(dayKeyFor(instant, "Asia/Karachi")).toBe("2026-12-03");
    expect(dayKeyFor(instant, "America/New_York")).toBe("2026-12-02");
  });

  it("shifts across month and year boundaries", () => {
    expect(shiftDayKey("2026-03-01", -1)).toBe("2026-02-28");
    expect(shiftDayKey("2027-01-01", -1)).toBe("2026-12-31");
    expect(recentDayKeys("2026-12-02", 3)).toEqual(["2026-12-02", "2026-12-01", "2026-11-30"]);
  });

  it("falls back to UTC for a missing or unknown time zone", () => {
    expect(resolveAnalyticsTimeZone(undefined)).toBe("UTC");
    expect(resolveAnalyticsTimeZone("Not/AZone")).toBe("UTC");
    expect(resolveAnalyticsTimeZone(" Europe/London ")).toBe("Europe/London");
  });
});

function build(entries: [day: string, tool: AnalyticsTool, kind: "visit" | "action", country: EventCountry, times: number][]): AnalyticsCounts {
  let counts = createEmptyAnalyticsCounts();
  for (const [day, tool, kind, country, times] of entries) {
    for (let i = 0; i < times; i++) counts = addAnalyticsEvent(counts, day, { tool, kind }, country);
  }
  return counts;
}

describe("addAnalyticsEvent", () => {
  it("increments the tally sparsely and without mutating the input", () => {
    const empty = createEmptyAnalyticsCounts();
    const once = addAnalyticsEvent(empty, "2026-12-03", { tool: "world-clock", kind: "visit" });
    expect(empty.days).toEqual({});
    expect(once.days["2026-12-03"]).toEqual({ "world-clock": { visits: 1, actions: 0 } });
  });

  it("adds a country counter only when a country is given", () => {
    const counts = build([
      ["2026-12-03", "alarms", "visit", null, 1],
      ["2026-12-03", "alarms", "visit", "PK", 2],
      ["2026-12-03", "alarms", "action", "PK", 1],
      ["2026-12-03", "alarms", "visit", UNKNOWN_COUNTRY, 1],
    ]);
    expect(counts.days["2026-12-03"].alarms).toEqual({
      visits: 4,
      actions: 1,
      countries: { PK: { visits: 2, actions: 1 }, unknown: { visits: 1, actions: 0 } },
    });
  });

  it("ignores an invalid country key rather than storing it", () => {
    const counts = addAnalyticsEvent(createEmptyAnalyticsCounts(), "2026-12-03", { tool: "stopwatch", kind: "visit" }, "203.0.113.9");
    expect(counts.days["2026-12-03"].stopwatch).toEqual({ visits: 1, actions: 0 });
  });

  it("drops days older than the retention window", () => {
    let counts = addAnalyticsEvent(createEmptyAnalyticsCounts(), "2025-01-01", { tool: "pomodoro", kind: "visit" });
    const today = shiftDayKey("2025-01-01", ANALYTICS_RETENTION_DAYS);
    counts = addAnalyticsEvent(counts, today, { tool: "pomodoro", kind: "visit" });
    expect(Object.keys(counts.days)).toEqual([today]);
  });
});

describe("summarizeAnalytics", () => {
  it("totals visits and actions for today, 7 and 30 days, per tool and overall", () => {
    const summary = summarizeAnalytics(
      build([
        ["2026-12-03", "stopwatch", "visit", null, 3], // today
        ["2026-12-03", "stopwatch", "action", null, 1],
        ["2026-11-27", "stopwatch", "visit", null, 2], // 6 days ago
        ["2026-11-26", "stopwatch", "visit", null, 5], // 7 days ago: outside 7
        ["2026-11-04", "stopwatch", "visit", null, 7], // 29 days ago
        ["2026-11-03", "stopwatch", "visit", null, 11], // 30 days ago: outside 30
        ["2026-12-02", "time-zone-converter", "action", null, 4],
        ["2026-12-03", "ambient-sounds", "visit", null, 1],
      ]),
      NOW,
      "UTC",
    );
    const tool = (id: AnalyticsTool) => summary.tools.find((t) => t.tool === id)!;
    expect(summary.tools.map((t) => t.tool)).toEqual([...ANALYTICS_TOOLS]);
    expect(tool("stopwatch").visits).toEqual({ today: 3, last7Days: 5, last30Days: 17 });
    expect(tool("stopwatch").actions).toEqual({ today: 1, last7Days: 1, last30Days: 1 });
    expect(tool("stopwatch").actionLabel).toBe("Runs started");
    expect(tool("time-zone-converter").actions).toEqual({ today: 0, last7Days: 4, last30Days: 4 });
    expect(summary.total.visits).toEqual({ today: 4, last7Days: 6, last30Days: 18 });
    expect(summary.total.actions).toEqual({ today: 1, last7Days: 5, last30Days: 5 });
    expect(summary.daily).toHaveLength(30);
    expect(summary.daily[1].counts["time-zone-converter"]).toEqual({ visits: 0, actions: 4 });
    expect(summary.daily[0].counts.alarms).toEqual({ visits: 0, actions: 0 });
  });

  it("breaks visits and actions down by country, busiest first, Unknown and Not recorded last; rows sum to totals", () => {
    const summary = summarizeAnalytics(
      build([
        ["2026-12-03", "world-clock", "visit", "US", 2],
        ["2026-12-03", "world-clock", "visit", "PK", 5],
        ["2026-12-03", "world-clock", "action", "PK", 1],
        ["2026-11-30", "world-clock", "visit", "GB", 1], // 3 days ago
        ["2026-11-20", "world-clock", "visit", "US", 4], // 13 days ago: 30-day only
        ["2026-12-03", "world-clock", "visit", UNKNOWN_COUNTRY, 1],
        ["2026-12-03", "world-clock", "visit", null, 3], // lookup off
        ["2026-12-03", "world-clock", "action", null, 2],
      ]),
      NOW,
      "UTC",
    );
    const worldClock = summary.tools.find((t) => t.tool === "world-clock")!;
    expect(worldClock.countries.map((row) => row.country)).toEqual(["US", "PK", "GB", UNKNOWN_COUNTRY, NOT_RECORDED_COUNTRY]);
    const row = (country: string) => worldClock.countries.find((r) => r.country === country)!;
    expect(row("US").visits).toEqual({ today: 2, last7Days: 2, last30Days: 6 });
    expect(row("PK")).toEqual({ country: "PK", visits: { today: 5, last7Days: 5, last30Days: 5 }, actions: { today: 1, last7Days: 1, last30Days: 1 } });
    expect(row("GB").visits).toEqual({ today: 0, last7Days: 1, last30Days: 1 });
    expect(row(UNKNOWN_COUNTRY).visits.today).toBe(1);
    expect(row(NOT_RECORDED_COUNTRY)).toEqual({
      country: NOT_RECORDED_COUNTRY,
      visits: { today: 3, last7Days: 3, last30Days: 3 },
      actions: { today: 2, last7Days: 2, last30Days: 2 },
    });
    const sum = (field: "visits" | "actions") => worldClock.countries.reduce((total, r) => total + r[field].last30Days, 0);
    expect(sum("visits")).toBe(worldClock.visits.last30Days);
    expect(sum("actions")).toBe(worldClock.actions.last30Days);
  });

  it("has no country rows for a tool with no events", () => {
    const summary = summarizeAnalytics(createEmptyAnalyticsCounts(), NOW, "UTC");
    expect(summary.tools.every((t) => t.countries.length === 0)).toBe(true);
    expect(summary.total.visits).toEqual({ today: 0, last7Days: 0, last30Days: 0 });
  });
});

describe("old records (version 1 fixture from the first release)", () => {
  const v1 = JSON.parse(fixture("counts-v1.json"));

  it("migrates with every total unchanged: starts become actions, no countries invented", () => {
    const parsed = parseStoredAnalyticsCounts(v1)!;
    expect(parsed.version).toBe(2);
    expect(parsed.days["2026-12-02"]).toEqual({
      stopwatch: { visits: 2, actions: 2 },
      countdown: { visits: 2, actions: 3 },
      pomodoro: { visits: 2, actions: 2 },
    });
    expect(parsed.days["2026-11-28"].stopwatch).toEqual({ visits: 5, actions: 1 });
    expect(JSON.stringify(parsed)).not.toContain("countries");
  });

  it("shows historical totals as Not recorded, then adds new country-tagged events alongside them", () => {
    let counts = parseStoredAnalyticsCounts(v1)!;
    counts = addAnalyticsEvent(counts, "2026-12-03", { tool: "stopwatch", kind: "visit" }, "AU");
    counts = addAnalyticsEvent(counts, "2026-12-02", { tool: "stopwatch", kind: "action" }, "AU");
    const stopwatch = summarizeAnalytics(counts, NOW, "UTC").tools.find((t) => t.tool === "stopwatch")!;
    expect(stopwatch.visits.last30Days).toBe(2 + 5 + 1);
    expect(stopwatch.actions.last30Days).toBe(2 + 1 + 1);
    expect(stopwatch.countries).toEqual([
      { country: "AU", visits: { today: 1, last7Days: 1, last30Days: 1 }, actions: { today: 0, last7Days: 1, last30Days: 1 } },
      { country: NOT_RECORDED_COUNTRY, visits: { today: 0, last7Days: 7, last30Days: 7 }, actions: { today: 0, last7Days: 3, last30Days: 3 } },
    ]);
    // The old day keeps its original tally; the AU action is counted on top, not assigned to the history.
    expect(counts.days["2026-12-02"].stopwatch).toEqual({ visits: 2, actions: 3, countries: { AU: { visits: 0, actions: 1 } } });
  });

  it("round-trips a version 2 document, dropping bad days, tools, countries and values", () => {
    const counts = build([["2026-12-03", "alarms", "action", "PK", 1]]);
    expect(parseStoredAnalyticsCounts(JSON.parse(JSON.stringify(counts)))).toEqual(counts);
    const parsed = parseStoredAnalyticsCounts({
      version: 2,
      days: {
        "not-a-day": {},
        "2026-12-03": {
          stopwatch: { visits: -1, actions: 2, countries: { us: { visits: 1 }, "203.0.113.9": { visits: 1 }, PK: { visits: 1, actions: 0 } } },
          settings: { visits: 9 },
        },
      },
    })!;
    expect(Object.keys(parsed.days)).toEqual(["2026-12-03"]);
    expect(parsed.days["2026-12-03"]).toEqual({ stopwatch: { visits: 0, actions: 2, countries: { PK: { visits: 1, actions: 0 } } } });
    expect(parseStoredAnalyticsCounts({ version: 3, days: {} })).toBeNull();
    expect(parseStoredAnalyticsCounts(null)).toBeNull();
  });
});

describe("countryLabel", () => {
  it("names countries and the two special rows", () => {
    expect(countryLabel("PK")).toBe("Pakistan");
    expect(countryLabel("GB")).toBe("United Kingdom");
    expect(countryLabel(UNKNOWN_COUNTRY)).toBe("Unknown");
    expect(countryLabel(NOT_RECORDED_COUNTRY)).toBe("Not recorded");
  });
});

describe("isLikelyBot", () => {
  it("flags crawlers, headless browsers, scripts and missing user agents", () => {
    for (const ua of [null, "", "Mozilla/5.0 (compatible; Googlebot/2.1)", "Mozilla/5.0 HeadlessChrome/131.0.0.0", "curl/8.4.0", "python-requests/2.31"]) {
      expect(isLikelyBot(ua)).toBe(true);
    }
  });

  it("lets ordinary browsers through", () => {
    expect(isLikelyBot("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")).toBe(false);
  });
});
