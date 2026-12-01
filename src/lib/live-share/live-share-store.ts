/**
 * Server-side persistence for live shares.
 *
 * **Storage choice (Live Sharing Phase 1):** one JSON file per share on
 * the local filesystem (default `.data/live-shares/`, gitignored;
 * override with `IGNIWATCH_LIVE_SHARE_DIR`). The app has no database and
 * no hosting decision yet (docs/ARCHITECTURE.md, "Hosting/deployment"),
 * and this phase is local-only — a file store needs no new dependency or
 * external service, survives a server restart, and is enough for a
 * single Node process (`next dev` / `next start`).
 *
 * It is NOT suitable for serverless or multi-instance hosting (no shared
 * disk, no cross-process locking). Everything outside this file talks to
 * the `LiveShareStore` interface only, so a hosted KV/Redis/database
 * adapter can replace `createFileLiveShareStore` without touching the
 * route handlers or domain logic.
 *
 * Writes go to a temp file and are renamed into place, so a reader never
 * sees a half-written record. Read-modify-write updates for the same id
 * are serialized with an in-process lock.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import {
  isLiveCountdownRecordExpired,
  isValidLiveShareId,
  LIVE_SHARE_RETENTION_MS,
  type LiveCountdownRecord,
} from "./live-countdown";

export type LiveShareStore = {
  create(record: LiveCountdownRecord): Promise<void>;
  /** Null when missing or expired (expired records are deleted on read). */
  get(id: string, now: number): Promise<LiveCountdownRecord | null>;
  /**
   * Atomically reads, transforms, and writes one record. `mutate` returns
   * the record to store, or null to leave it unchanged. Resolves to the
   * value `mutate` saw (null when missing/expired) and what it returned.
   */
  update(
    id: string,
    now: number,
    mutate: (record: LiveCountdownRecord) => LiveCountdownRecord | null,
  ): Promise<{ before: LiveCountdownRecord | null; after: LiveCountdownRecord | null }>;
  delete(id: string): Promise<void>;
  /** Deletes every expired record. Best-effort. */
  sweepExpired(now: number): Promise<number>;
};

const RENAME_RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

async function renameWithRetry(from: string, to: string): Promise<void> {
  // Windows can briefly refuse to replace a file another handle has open
  // (a concurrent reader); a short retry covers that window.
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

function isStoredRecord(value: unknown): value is LiveCountdownRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<LiveCountdownRecord>;
  return (
    typeof record.id === "string" &&
    record.kind === "countdown" &&
    typeof record.ownerTokenHash === "string" &&
    typeof record.updatedAt === "number" &&
    typeof record.revision === "number" &&
    typeof record.state === "object" &&
    record.state !== null
  );
}

export function createFileLiveShareStore(directory: string): LiveShareStore {
  const locks = new Map<string, Promise<unknown>>();

  function filePathFor(id: string): string {
    // The id is validated before it ever reaches a path — no traversal.
    if (!isValidLiveShareId(id)) throw new Error("Invalid live share id.");
    return path.join(directory, `${id}.json`);
  }

  async function withLock<T>(id: string, task: () => Promise<T>): Promise<T> {
    const previous = locks.get(id) ?? Promise.resolve();
    const next = previous.then(task, task);
    const settled = next.catch(() => undefined);
    locks.set(id, settled);
    try {
      return await next;
    } finally {
      if (locks.get(id) === settled) locks.delete(id);
    }
  }

  async function readRecord(id: string): Promise<LiveCountdownRecord | null> {
    try {
      const parsed: unknown = JSON.parse(await fs.readFile(filePathFor(id), "utf8"));
      return isStoredRecord(parsed) ? parsed : null;
    } catch (error) {
      if (isErrnoException(error) && error.code === "ENOENT") return null;
      if (error instanceof SyntaxError) return null;
      throw error;
    }
  }

  async function writeRecord(record: LiveCountdownRecord): Promise<void> {
    await fs.mkdir(directory, { recursive: true });
    const target = filePathFor(record.id);
    const temp = `${target}.${randomBytes(6).toString("hex")}.tmp`;
    await fs.writeFile(temp, JSON.stringify(record), "utf8");
    try {
      await renameWithRetry(temp, target);
    } catch (error) {
      await fs.rm(temp, { force: true });
      throw error;
    }
  }

  async function removeRecord(id: string): Promise<void> {
    await fs.rm(filePathFor(id), { force: true });
  }

  async function getFresh(id: string, now: number): Promise<LiveCountdownRecord | null> {
    const record = await readRecord(id);
    if (record === null) return null;
    if (isLiveCountdownRecordExpired(record, now)) {
      await removeRecord(id);
      return null;
    }
    return record;
  }

  return {
    async create(record) {
      await withLock(record.id, () => writeRecord(record));
    },

    async get(id, now) {
      if (!isValidLiveShareId(id)) return null;
      return getFresh(id, now);
    },

    async update(id, now, mutate) {
      if (!isValidLiveShareId(id)) return { before: null, after: null };
      return withLock(id, async () => {
        const before = await getFresh(id, now);
        if (before === null) return { before: null, after: null };
        const after = mutate(before);
        if (after !== null) await writeRecord(after);
        return { before, after };
      });
    },

    async delete(id) {
      if (!isValidLiveShareId(id)) return;
      await withLock(id, () => removeRecord(id));
    },

    async sweepExpired(now) {
      let entries: string[];
      try {
        entries = await fs.readdir(directory);
      } catch {
        return 0;
      }
      let removed = 0;
      for (const entry of entries) {
        const fullPath = path.join(directory, entry);
        if (entry.endsWith(".tmp")) {
          // Orphaned temp file from a crashed write.
          try {
            const stats = await fs.stat(fullPath);
            if (now - stats.mtimeMs > LIVE_SHARE_RETENTION_MS) await fs.rm(fullPath, { force: true });
          } catch {
            // Best-effort cleanup.
          }
          continue;
        }
        if (!entry.endsWith(".json")) continue;
        const id = entry.slice(0, -".json".length);
        if (!isValidLiveShareId(id)) continue;
        try {
          await withLock(id, async () => {
            const record = await readRecord(id);
            if (record !== null && isLiveCountdownRecordExpired(record, now)) {
              await removeRecord(id);
              removed++;
            }
          });
        } catch {
          // Best-effort cleanup — one unreadable file never stops the sweep.
        }
      }
      return removed;
    },
  };
}

const SWEEP_INTERVAL_MS = 10 * 60 * 1000;

type GlobalWithStore = typeof globalThis & {
  __igniwatchLiveShareStore?: { store: LiveShareStore; lastSweepAt: number };
};

/**
 * The process-wide store. Held on `globalThis` so every route handler
 * bundle (and dev-mode hot reloads) share one instance — and therefore
 * one set of per-id locks.
 */
export function getLiveShareStore(): LiveShareStore {
  const globalScope = globalThis as GlobalWithStore;
  if (!globalScope.__igniwatchLiveShareStore) {
    const directory =
      process.env.IGNIWATCH_LIVE_SHARE_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), ".data", "live-shares");
    globalScope.__igniwatchLiveShareStore = { store: createFileLiveShareStore(directory), lastSweepAt: 0 };
  }
  return globalScope.__igniwatchLiveShareStore.store;
}

/** Runs `sweepExpired` at most once per interval; never throws, never awaited by callers. */
export function maybeSweepExpiredLiveShares(now: number): void {
  const globalScope = globalThis as GlobalWithStore;
  const holder = globalScope.__igniwatchLiveShareStore;
  if (!holder || now - holder.lastSweepAt < SWEEP_INTERVAL_MS) return;
  holder.lastSweepAt = now;
  holder.store.sweepExpired(now).catch(() => undefined);
}
