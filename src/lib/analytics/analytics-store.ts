/**
 * Server-side persistence for owner analytics: one small JSON file of
 * aggregate counters (`counts.json`) in a configurable directory.
 *
 * - Directory: `IGNIWATCH_ANALYTICS_DIR`, else `.data/analytics/` under
 *   the working directory (gitignored). Point it outside the release
 *   directory in production so counts survive deploys and release changes.
 * - Same single-process model as the live-share file store: counts are
 *   loaded once and kept in memory, and every write is atomic (temp file +
 *   rename), so a reader never sees a half-written file. Writes are
 *   coalesced: a burst of events becomes one write. `record` resolves once
 *   a write containing its event has reached disk, so an acknowledged event
 *   survives a restart.
 * - Not for serverless or multi-instance hosting (no shared disk, no
 *   cross-process locking). Callers depend only on `AnalyticsStore`.
 * - A corrupt file is moved aside (`counts.corrupt-<time>.json`), never
 *   silently overwritten, and counting starts again from zero.
 * - A version 1 file (first release) is read with its totals unchanged and
 *   rewritten as version 2 on the next event.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  addAnalyticsEvent,
  createEmptyAnalyticsCounts,
  dayKeyFor,
  parseStoredAnalyticsCounts,
  resolveAnalyticsTimeZone,
  type AnalyticsCounts,
  type AnalyticsEvent,
  type EventCountry,
} from "./analytics-model";

export type AnalyticsStore = {
  /** Adds one event on `now`'s day (with its country, or null when lookup is off); resolves once it is on disk. */
  record(event: AnalyticsEvent, now: number, country?: EventCountry): Promise<void>;
  /** The current counters (a snapshot; callers must not mutate it). */
  read(): Promise<AnalyticsCounts>;
  readonly timeZone: string;
};

const COUNTS_FILE = "counts.json";
const RENAME_RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (error) {
      if (attempt >= 5 || !isErrnoException(error) || !RENAME_RETRY_CODES.has(error.code ?? "")) throw error;
      await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
    }
  }
}

export function createFileAnalyticsStore(directory: string, timeZone: string): AnalyticsStore {
  const filePath = path.join(directory, COUNTS_FILE);
  let counts: AnalyticsCounts = createEmptyAnalyticsCounts();
  let loading: Promise<void> | null = null;
  let writing: Promise<void> | null = null;
  let queued: Promise<void> | null = null;

  async function load(): Promise<void> {
    let text: string;
    try {
      text = await fs.readFile(filePath, "utf8");
    } catch (error) {
      if (isErrnoException(error) && error.code === "ENOENT") return;
      throw error;
    }
    let parsed: AnalyticsCounts | null = null;
    try {
      parsed = parseStoredAnalyticsCounts(JSON.parse(text));
    } catch {
      parsed = null;
    }
    if (parsed) {
      counts = parsed;
      return;
    }
    const aside = path.join(directory, `counts.corrupt-${Date.now()}.json`);
    await fs.rename(filePath, aside).catch(() => undefined);
    console.error(`[analytics] ${filePath} was unreadable; moved it to ${aside} and started from zero.`);
  }

  function ensureLoaded(): Promise<void> {
    loading ??= load().catch((error) => {
      loading = null; // retry on the next call
      throw error;
    });
    return loading;
  }

  async function writeNow(): Promise<void> {
    await fs.mkdir(directory, { recursive: true });
    const temp = `${filePath}.${randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(temp, JSON.stringify(counts), "utf8");
    try {
      await renameWithRetry(temp, filePath);
    } catch (error) {
      await fs.rm(temp, { force: true });
      throw error;
    }
  }

  /** Resolves after a write that started after this call has finished (one write at a time, bursts coalesced). */
  function flush(): Promise<void> {
    if (!writing) {
      writing = writeNow().finally(() => {
        writing = null;
      });
      return writing;
    }
    queued ??= writing
      .catch(() => undefined)
      .then(() => {
        queued = null;
        return flush();
      });
    return queued;
  }

  return {
    timeZone,
    async record(event, now, country = null) {
      await ensureLoaded();
      counts = addAnalyticsEvent(counts, dayKeyFor(now, timeZone), event, country);
      await flush();
    },
    async read() {
      await ensureLoaded();
      return counts;
    },
  };
}

type GlobalWithAnalyticsStore = typeof globalThis & { __igniwatchAnalyticsStore?: AnalyticsStore };

export function resolveAnalyticsDirectory(env: NodeJS.ProcessEnv = process.env): string {
  return env.IGNIWATCH_ANALYTICS_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "analytics");
}

/** The process-wide store, shared by every route bundle (and dev hot reloads). */
export function getAnalyticsStore(): AnalyticsStore {
  const scope = globalThis as GlobalWithAnalyticsStore;
  scope.__igniwatchAnalyticsStore ??= createFileAnalyticsStore(
    resolveAnalyticsDirectory(),
    resolveAnalyticsTimeZone(process.env.IGNIWATCH_ANALYTICS_TIME_ZONE),
  );
  return scope.__igniwatchAnalyticsStore;
}
