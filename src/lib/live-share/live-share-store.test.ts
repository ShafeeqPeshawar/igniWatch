import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createFileLiveShareStore, type LiveShareStore } from "./live-share-store";
import {
  applyLiveCountdownUpdate,
  createLiveCountdownRecord,
  LIVE_SHARE_RETENTION_MS,
} from "./live-countdown";
import {
  generateLiveShareId,
  generateOwnerToken,
  hashOwnerToken,
  readBearerToken,
  verifyOwnerToken,
} from "./live-share-tokens";
import { isValidLiveShareId } from "./live-countdown";

const T0 = 1_800_000_000_000;

describe("live share tokens", () => {
  it("generates valid, distinct ids and tokens", () => {
    const id = generateLiveShareId();
    expect(isValidLiveShareId(id)).toBe(true);
    expect(generateLiveShareId()).not.toBe(id);
    expect(generateOwnerToken()).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("verifies only the matching token", () => {
    const token = generateOwnerToken();
    const hash = hashOwnerToken(token);
    expect(hash).not.toContain(token);
    expect(verifyOwnerToken(token, hash)).toBe(true);
    expect(verifyOwnerToken(generateOwnerToken(), hash)).toBe(false);
    expect(verifyOwnerToken(token, "")).toBe(false);
  });

  it("parses only well-formed bearer headers", () => {
    const token = generateOwnerToken();
    expect(readBearerToken(`Bearer ${token}`)).toBe(token);
    expect(readBearerToken(null)).toBeNull();
    expect(readBearerToken(token)).toBeNull();
    expect(readBearerToken("Bearer short")).toBeNull();
  });
});

describe("file live share store", () => {
  let directory: string;
  let store: LiveShareStore;

  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "igniwatch-live-share-"));
    store = createFileLiveShareStore(directory);
  });

  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  function makeRecord(now = T0) {
    return createLiveCountdownRecord({
      id: generateLiveShareId(),
      ownerTokenHash: hashOwnerToken(generateOwnerToken()),
      update: { status: "running", durationMs: 60_000, remainingMs: 60_000, revision: 1 },
      serverNow: now,
    });
  }

  it("persists and reads back a record, and a fresh store instance sees it (restart)", async () => {
    const record = makeRecord();
    await store.create(record);
    expect(await store.get(record.id, T0)).toEqual(record);
    expect(await createFileLiveShareStore(directory).get(record.id, T0 + 1000)).toEqual(record);
    const raw = await readFile(path.join(directory, `${record.id}.json`), "utf8");
    expect(JSON.parse(raw).id).toBe(record.id);
  });

  it("returns null for unknown or malformed ids without touching the filesystem path", async () => {
    expect(await store.get(generateLiveShareId(), T0)).toBeNull();
    expect(await store.get("../../secrets", T0)).toBeNull();
  });

  it("serializes concurrent updates so none are lost", async () => {
    const record = makeRecord();
    await store.create(record);
    await Promise.all(
      Array.from({ length: 10 }, () =>
        store.update(record.id, T0, (current) => {
          if (current.kind !== "countdown") return null;
          const result = applyLiveCountdownUpdate(
            current,
            { status: "paused", durationMs: 60_000, remainingMs: 1000, revision: current.revision + 1 },
            T0,
          );
          return result.ok ? result.record : null;
        }),
      ),
    );
    expect((await store.get(record.id, T0))?.revision).toBe(11);
    expect((await readdir(directory)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("leaves the record unchanged when mutate returns null", async () => {
    const record = makeRecord();
    await store.create(record);
    const result = await store.update(record.id, T0, () => null);
    expect(result).toEqual({ before: record, after: null });
    expect(await store.get(record.id, T0)).toEqual(record);
  });

  it("deletes records", async () => {
    const record = makeRecord();
    await store.create(record);
    await store.delete(record.id);
    expect(await store.get(record.id, T0)).toBeNull();
  });

  it("treats expired records as missing and sweeps them", async () => {
    const old = makeRecord(T0);
    const fresh = makeRecord(T0 + LIVE_SHARE_RETENTION_MS);
    await store.create(old);
    await store.create(fresh);
    const later = T0 + 60_000 + LIVE_SHARE_RETENTION_MS + 1;
    expect(await store.sweepExpired(later)).toBe(1);
    expect(await store.get(old.id, later)).toBeNull();
    expect(await store.get(fresh.id, later)).not.toBeNull();
  });
});
