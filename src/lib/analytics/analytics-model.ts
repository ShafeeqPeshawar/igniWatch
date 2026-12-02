/**
 * Owner analytics: pure, framework-independent domain logic. No I/O, no
 * React, no Next.js.
 *
 * Privacy model: only aggregate counters are kept, one number per (day,
 * tool, event kind). Never stored: IP addresses, user agents, visitor or
 * session identifiers, cookies, referrers, or location. An event carries
 * only a tool name and an event kind, and the server adds the day.
 */

export const ANALYTICS_TOOLS = ["stopwatch", "countdown", "pomodoro"] as const;
export type AnalyticsTool = (typeof ANALYTICS_TOOLS)[number];

export const ANALYTICS_EVENT_KINDS = ["visit", "start"] as const;
export type AnalyticsEventKind = (typeof ANALYTICS_EVENT_KINDS)[number];

export type AnalyticsEvent = { tool: AnalyticsTool; kind: AnalyticsEventKind };

export const ANALYTICS_TOOL_LABELS: Record<AnalyticsTool, string> = {
  stopwatch: "Stopwatch",
  countdown: "Countdown Timer",
  pomodoro: "Pomodoro Timer",
};

export type ToolDayCounts = { visits: number; starts: number };
export type DayCounts = Record<AnalyticsTool, ToolDayCounts>;

/** The persisted document: per-day counters keyed by "YYYY-MM-DD" in the configured time zone. */
export type AnalyticsCounts = { version: 1; days: Record<string, DayCounts> };

/** Days of history kept; older days are dropped on write. More than the 30-day window, for later reports. */
export const ANALYTICS_RETENTION_DAYS = 400;
export const ANALYTICS_MAX_EVENT_BODY_BYTES = 256;
export const DEFAULT_ANALYTICS_TIME_ZONE = "UTC";

export function createEmptyAnalyticsCounts(): AnalyticsCounts {
  return { version: 1, days: {} };
}

function emptyDay(): DayCounts {
  return {
    stopwatch: { visits: 0, starts: 0 },
    countdown: { visits: 0, starts: 0 },
    pomodoro: { visits: 0, starts: 0 },
  };
}

export function isAnalyticsTool(value: unknown): value is AnalyticsTool {
  return typeof value === "string" && (ANALYTICS_TOOLS as readonly string[]).includes(value);
}

/** Accepts exactly `{ tool, kind }` with known values; anything else is rejected. */
export function parseAnalyticsEvent(value: unknown): AnalyticsEvent | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("tool") || !keys.includes("kind")) return null;
  const { tool, kind } = value as { tool: unknown; kind: unknown };
  if (!isAnalyticsTool(tool)) return null;
  if (typeof kind !== "string" || !(ANALYTICS_EVENT_KINDS as readonly string[]).includes(kind)) return null;
  return { tool, kind: kind as AnalyticsEventKind };
}

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/** Validates a stored document; unknown days/tools are dropped, a wrong shape yields null. */
export function parseStoredAnalyticsCounts(value: unknown): AnalyticsCounts | null {
  if (typeof value !== "object" || value === null) return null;
  const { version, days } = value as { version?: unknown; days?: unknown };
  if (version !== 1 || typeof days !== "object" || days === null || Array.isArray(days)) return null;
  const result = createEmptyAnalyticsCounts();
  for (const [day, raw] of Object.entries(days)) {
    if (!DAY_KEY_PATTERN.test(day) || typeof raw !== "object" || raw === null) continue;
    const counts = emptyDay();
    for (const tool of ANALYTICS_TOOLS) {
      const entry = (raw as Record<string, unknown>)[tool] as { visits?: unknown; starts?: unknown } | undefined;
      if (entry && isCount(entry.visits)) counts[tool].visits = entry.visits;
      if (entry && isCount(entry.starts)) counts[tool].starts = entry.starts;
    }
    result.days[day] = counts;
  }
  return result;
}

/** True when `timeZone` is an IANA zone this runtime's Intl understands. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function resolveAnalyticsTimeZone(configured: string | undefined): string {
  const value = configured?.trim();
  return value && isValidTimeZone(value) ? value : DEFAULT_ANALYTICS_TIME_ZONE;
}

/** The calendar day ("YYYY-MM-DD") of `now` in `timeZone`. */
export function dayKeyFor(now: number, timeZone: string): string {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Calendar arithmetic on a day key (time-zone independent once the key is known). */
export function shiftDayKey(dayKey: string, deltaDays: number): string {
  const [year, month, day] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + deltaDays)).toISOString().slice(0, 10);
}

/** The last `count` day keys ending with `today`, newest first. */
export function recentDayKeys(today: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => shiftDayKey(today, -index));
}

/** Returns a new document with one event added on `day`, dropping days past retention. */
export function addAnalyticsEvent(counts: AnalyticsCounts, day: string, event: AnalyticsEvent): AnalyticsCounts {
  const current = counts.days[day] ?? emptyDay();
  const field = event.kind === "visit" ? "visits" : "starts";
  const nextDay: DayCounts = { ...current, [event.tool]: { ...current[event.tool], [field]: current[event.tool][field] + 1 } };
  const oldestKept = shiftDayKey(day, -(ANALYTICS_RETENTION_DAYS - 1));
  const days: Record<string, DayCounts> = {};
  for (const [key, value] of Object.entries(counts.days)) {
    if (key >= oldestKept) days[key] = value;
  }
  days[day] = nextDay;
  return { version: 1, days };
}

export type WindowTotals = { today: number; last7Days: number; last30Days: number };
export type ToolSummary = { tool: AnalyticsTool; label: string; visits: WindowTotals; starts: WindowTotals };
export type DailyRow = { day: string; counts: DayCounts };
export type AnalyticsSummary = {
  timeZone: string;
  today: string;
  tools: ToolSummary[];
  total: { visits: WindowTotals; starts: WindowTotals };
  /** The last 30 days, newest first (days with no events are included as zeros). */
  daily: DailyRow[];
};

function windowTotals(counts: AnalyticsCounts, keys: string[], tool: AnalyticsTool, field: keyof ToolDayCounts): WindowTotals {
  const sum = (n: number) => keys.slice(0, n).reduce((total, key) => total + (counts.days[key]?.[tool][field] ?? 0), 0);
  return { today: sum(1), last7Days: sum(7), last30Days: sum(30) };
}

function addTotals(a: WindowTotals, b: WindowTotals): WindowTotals {
  return { today: a.today + b.today, last7Days: a.last7Days + b.last7Days, last30Days: a.last30Days + b.last30Days };
}

/** Today / last 7 days / last 30 days (each including today) per tool and overall. */
export function summarizeAnalytics(counts: AnalyticsCounts, now: number, timeZone: string): AnalyticsSummary {
  const today = dayKeyFor(now, timeZone);
  const keys = recentDayKeys(today, 30);
  const tools = ANALYTICS_TOOLS.map((tool) => ({
    tool,
    label: ANALYTICS_TOOL_LABELS[tool],
    visits: windowTotals(counts, keys, tool, "visits"),
    starts: windowTotals(counts, keys, tool, "starts"),
  }));
  const zero: WindowTotals = { today: 0, last7Days: 0, last30Days: 0 };
  return {
    timeZone,
    today,
    tools,
    total: {
      visits: tools.reduce((total, tool) => addTotals(total, tool.visits), zero),
      starts: tools.reduce((total, tool) => addTotals(total, tool.starts), zero),
    },
    daily: keys.map((day) => ({ day, counts: counts.days[day] ?? emptyDay() })),
  };
}

const BOT_USER_AGENT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl|wget|python|httpclient|java\//i;

/**
 * Best-effort filter so crawlers that run JavaScript don't inflate the
 * counts. The user agent is only tested here and is never stored.
 */
export function isLikelyBot(userAgent: string | null): boolean {
  return !userAgent || BOT_USER_AGENT.test(userAgent);
}
