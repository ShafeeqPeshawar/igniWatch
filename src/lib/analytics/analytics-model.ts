/**
 * Owner analytics: pure, framework-independent domain logic. No I/O, no
 * React, no Next.js.
 *
 * Privacy model: only aggregate counters are kept, one number per (day,
 * tool, visit-or-action[, country]). Never stored: IP addresses, user
 * agents, visitor or session identifiers, cookies, referrers, or any event
 * log. An event carries only a tool and a kind. The server adds the day
 * and, when country lookup is enabled, a country code resolved in memory.
 *
 * Countries are an optional breakdown recorded only for events counted
 * while country lookup is on. Older totals (version 1 files, or events
 * counted with lookup off) have no country, and the summary reports that
 * remainder as "not recorded". Totals are never assigned to a country after
 * the fact.
 */

export const ANALYTICS_TOOLS = [
  "stopwatch",
  "countdown",
  "pomodoro",
  "world-clock",
  "time-zone-converter",
  "alarms",
  "ambient-sounds",
] as const;
export type AnalyticsTool = (typeof ANALYTICS_TOOLS)[number];

export const ANALYTICS_EVENT_KINDS = ["visit", "action"] as const;
export type AnalyticsEventKind = (typeof ANALYTICS_EVENT_KINDS)[number];

export type AnalyticsEvent = { tool: AnalyticsTool; kind: AnalyticsEventKind };

export const ANALYTICS_TOOL_LABELS: Record<AnalyticsTool, string> = {
  stopwatch: "Stopwatch",
  countdown: "Countdown Timer",
  pomodoro: "Pomodoro Timer",
  "world-clock": "World Clock",
  "time-zone-converter": "Time Zone Converter",
  alarms: "Alarms",
  "ambient-sounds": "Ambient Sounds",
};

/** What each tool's single counted action means (the dashboard's row label). */
export const ANALYTICS_ACTION_LABELS: Record<AnalyticsTool, string> = {
  stopwatch: "Runs started",
  countdown: "Countdowns started",
  pomodoro: "Sessions started",
  "world-clock": "Cities added",
  "time-zone-converter": "Conversions completed",
  alarms: "Alarms saved",
  "ambient-sounds": "Sounds started",
};

/** Tools whose action was called "start" before version 2. Old cached pages may still send it. */
const LEGACY_START_TOOLS: readonly AnalyticsTool[] = ["stopwatch", "countdown", "pomodoro"];

export type Tally = { visits: number; actions: number };
/** `countries` holds only events counted while country lookup was on, so its sum may be less than the tally. */
export type ToolDayCounts = Tally & { countries?: Record<string, Tally> };
/** Sparse: a tool with no events that day is absent. */
export type DayCounts = Partial<Record<AnalyticsTool, ToolDayCounts>>;

/** The persisted document: per-day counters keyed by "YYYY-MM-DD" in the configured time zone. */
export type AnalyticsCounts = { version: 2; days: Record<string, DayCounts> };

/** A resolved country: ISO 3166-1 alpha-2 (upper case) or UNKNOWN_COUNTRY. Null means "not recorded" (lookup off). */
export type EventCountry = string | null;
export const UNKNOWN_COUNTRY = "unknown";
export const NOT_RECORDED_COUNTRY = "not-recorded";

/** Days of history kept; older days are dropped on write. More than the 30-day window, for later reports. */
export const ANALYTICS_RETENTION_DAYS = 400;
export const ANALYTICS_MAX_EVENT_BODY_BYTES = 256;
export const DEFAULT_ANALYTICS_TIME_ZONE = "UTC";

export function createEmptyAnalyticsCounts(): AnalyticsCounts {
  return { version: 2, days: {} };
}

export function isAnalyticsTool(value: unknown): value is AnalyticsTool {
  return typeof value === "string" && (ANALYTICS_TOOLS as readonly string[]).includes(value);
}

export function isCountryKey(value: string): boolean {
  return value === UNKNOWN_COUNTRY || /^[A-Z]{2}$/.test(value);
}

/**
 * Accepts exactly `{ tool, kind }` with known values; anything else is
 * rejected. The pre-version-2 timer kind "start" is read as "action".
 */
export function parseAnalyticsEvent(value: unknown): AnalyticsEvent | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const keys = Object.keys(value);
  if (keys.length !== 2 || !keys.includes("tool") || !keys.includes("kind")) return null;
  const { tool, kind } = value as { tool: unknown; kind: unknown };
  if (!isAnalyticsTool(tool)) return null;
  if (kind === "start" && LEGACY_START_TOOLS.includes(tool)) return { tool, kind: "action" };
  if (typeof kind !== "string" || !(ANALYTICS_EVENT_KINDS as readonly string[]).includes(kind)) return null;
  return { tool, kind: kind as AnalyticsEventKind };
}

const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function readTally(raw: unknown, actionsField: "actions" | "starts"): Tally {
  const entry = (typeof raw === "object" && raw !== null ? raw : {}) as Record<string, unknown>;
  return { visits: isCount(entry.visits) ? entry.visits : 0, actions: isCount(entry[actionsField]) ? (entry[actionsField] as number) : 0 };
}

/**
 * Validates a stored document. Version 2 is read as is. Version 1 (the
 * first release: three timers, `{ visits, starts }`) is migrated with its
 * totals unchanged, `starts` becoming `actions`, and no countries. Unknown
 * days, tools, countries and bad values are dropped. A wrong shape yields
 * null.
 */
export function parseStoredAnalyticsCounts(value: unknown): AnalyticsCounts | null {
  if (typeof value !== "object" || value === null) return null;
  const { version, days } = value as { version?: unknown; days?: unknown };
  if ((version !== 1 && version !== 2) || typeof days !== "object" || days === null || Array.isArray(days)) return null;
  const result = createEmptyAnalyticsCounts();
  for (const [day, rawDay] of Object.entries(days)) {
    if (!DAY_KEY_PATTERN.test(day) || typeof rawDay !== "object" || rawDay === null) continue;
    const parsedDay: DayCounts = {};
    for (const tool of ANALYTICS_TOOLS) {
      const rawTool = (rawDay as Record<string, unknown>)[tool];
      if (typeof rawTool !== "object" || rawTool === null) continue;
      const tally = readTally(rawTool, version === 1 ? "starts" : "actions");
      const entry: ToolDayCounts = { ...tally };
      const rawCountries = version === 2 ? (rawTool as { countries?: unknown }).countries : undefined;
      if (typeof rawCountries === "object" && rawCountries !== null && !Array.isArray(rawCountries)) {
        const countries: Record<string, Tally> = {};
        for (const [code, rawCountry] of Object.entries(rawCountries)) {
          if (isCountryKey(code)) countries[code] = readTally(rawCountry, "actions");
        }
        if (Object.keys(countries).length > 0) entry.countries = countries;
      }
      parsedDay[tool] = entry;
    }
    result.days[day] = parsedDay;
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

function bump(tally: Tally | undefined, kind: AnalyticsEventKind): Tally {
  const base = tally ?? { visits: 0, actions: 0 };
  return kind === "visit" ? { ...base, visits: base.visits + 1 } : { ...base, actions: base.actions + 1 };
}

/**
 * Returns a new document with one event added on `day`, dropping days past
 * retention. `country` null means lookup was off: only the tally changes.
 */
export function addAnalyticsEvent(counts: AnalyticsCounts, day: string, event: AnalyticsEvent, country: EventCountry = null): AnalyticsCounts {
  const currentDay = counts.days[day] ?? {};
  const current = currentDay[event.tool];
  const next: ToolDayCounts = { ...bump(current, event.kind) };
  if (current?.countries) next.countries = current.countries;
  if (country !== null && isCountryKey(country)) {
    next.countries = { ...(current?.countries ?? {}), [country]: bump(current?.countries?.[country], event.kind) };
  }
  const oldestKept = shiftDayKey(day, -(ANALYTICS_RETENTION_DAYS - 1));
  const days: Record<string, DayCounts> = {};
  for (const [key, value] of Object.entries(counts.days)) {
    if (key >= oldestKept) days[key] = value;
  }
  days[day] = { ...currentDay, [event.tool]: next };
  return { version: 2, days };
}

export type WindowTotals = { today: number; last7Days: number; last30Days: number };
export type CountryRow = { country: string; visits: WindowTotals; actions: WindowTotals };
export type ToolSummary = {
  tool: AnalyticsTool;
  label: string;
  actionLabel: string;
  visits: WindowTotals;
  actions: WindowTotals;
  /**
   * Last 30 days by country, busiest first. UNKNOWN_COUNTRY (lookup on, no
   * match) and NOT_RECORDED_COUNTRY (counted with lookup off, or before
   * countries existed) come last. Rows sum to the tool's totals.
   */
  countries: CountryRow[];
};
export type DailyRow = { day: string; counts: Record<AnalyticsTool, Tally> };
export type AnalyticsSummary = {
  timeZone: string;
  today: string;
  tools: ToolSummary[];
  total: { visits: WindowTotals; actions: WindowTotals };
  /** The last 30 days, newest first (days with no events are included as zeros). */
  daily: DailyRow[];
};

const ZERO: WindowTotals = { today: 0, last7Days: 0, last30Days: 0 };

function addTotals(a: WindowTotals, b: WindowTotals): WindowTotals {
  return { today: a.today + b.today, last7Days: a.last7Days + b.last7Days, last30Days: a.last30Days + b.last30Days };
}

function subtractTotals(a: WindowTotals, b: WindowTotals): WindowTotals {
  return { today: a.today - b.today, last7Days: a.last7Days - b.last7Days, last30Days: a.last30Days - b.last30Days };
}

/** Adds `value` to the windows that day index `index` (0 = today) falls in. */
function windowed(index: number, value: number): WindowTotals {
  return { today: index < 1 ? value : 0, last7Days: index < 7 ? value : 0, last30Days: value };
}

function isZero(totals: WindowTotals): boolean {
  return totals.today === 0 && totals.last7Days === 0 && totals.last30Days === 0;
}

function summarizeTool(counts: AnalyticsCounts, keys: string[], tool: AnalyticsTool): ToolSummary {
  let visits = ZERO;
  let actions = ZERO;
  const byCountry = new Map<string, { visits: WindowTotals; actions: WindowTotals }>();
  keys.forEach((key, index) => {
    const entry = counts.days[key]?.[tool];
    if (!entry) return;
    visits = addTotals(visits, windowed(index, entry.visits));
    actions = addTotals(actions, windowed(index, entry.actions));
    for (const [country, tally] of Object.entries(entry.countries ?? {})) {
      const row = byCountry.get(country) ?? { visits: ZERO, actions: ZERO };
      byCountry.set(country, {
        visits: addTotals(row.visits, windowed(index, tally.visits)),
        actions: addTotals(row.actions, windowed(index, tally.actions)),
      });
    }
  });

  const known = [...byCountry.entries()]
    .filter(([country]) => country !== UNKNOWN_COUNTRY)
    .map(([country, row]) => ({ country, ...row }))
    .sort((a, b) => b.visits.last30Days - a.visits.last30Days || b.actions.last30Days - a.actions.last30Days || a.country.localeCompare(b.country));
  const rows: CountryRow[] = [...known];
  const unknown = byCountry.get(UNKNOWN_COUNTRY);
  if (unknown) rows.push({ country: UNKNOWN_COUNTRY, ...unknown });

  const attributedVisits = rows.reduce((sum, row) => addTotals(sum, row.visits), ZERO);
  const attributedActions = rows.reduce((sum, row) => addTotals(sum, row.actions), ZERO);
  const notRecorded = { visits: subtractTotals(visits, attributedVisits), actions: subtractTotals(actions, attributedActions) };
  if (!isZero(notRecorded.visits) || !isZero(notRecorded.actions)) rows.push({ country: NOT_RECORDED_COUNTRY, ...notRecorded });

  return { tool, label: ANALYTICS_TOOL_LABELS[tool], actionLabel: ANALYTICS_ACTION_LABELS[tool], visits, actions, countries: rows };
}

/** Today / last 7 days / last 30 days (each including today) per tool, overall, and by country. */
export function summarizeAnalytics(counts: AnalyticsCounts, now: number, timeZone: string): AnalyticsSummary {
  const today = dayKeyFor(now, timeZone);
  const keys = recentDayKeys(today, 30);
  const tools = ANALYTICS_TOOLS.map((tool) => summarizeTool(counts, keys, tool));
  return {
    timeZone,
    today,
    tools,
    total: {
      visits: tools.reduce((sum, tool) => addTotals(sum, tool.visits), ZERO),
      actions: tools.reduce((sum, tool) => addTotals(sum, tool.actions), ZERO),
    },
    daily: keys.map((day) => ({
      day,
      counts: Object.fromEntries(
        ANALYTICS_TOOLS.map((tool) => {
          const entry = counts.days[day]?.[tool];
          return [tool, { visits: entry?.visits ?? 0, actions: entry?.actions ?? 0 }];
        }),
      ) as Record<AnalyticsTool, Tally>,
    })),
  };
}

/** Display name for a country key ("AU" → "Australia"). */
export function countryLabel(country: string): string {
  if (country === UNKNOWN_COUNTRY) return "Unknown";
  if (country === NOT_RECORDED_COUNTRY) return "Not recorded";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(country) ?? country;
  } catch {
    return country;
  }
}

const BOT_USER_AGENT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|monitor|curl|wget|python|httpclient|java\//i;

/**
 * Best-effort filter so crawlers that run JavaScript don't inflate the
 * counts. The user agent is only tested here and is never stored.
 */
export function isLikelyBot(userAgent: string | null): boolean {
  return !userAgent || BOT_USER_AGENT.test(userAgent);
}
