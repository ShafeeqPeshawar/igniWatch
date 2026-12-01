import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  applyLiveStopwatchUpdate,
  canCreateLiveStopwatchShare,
  createLiveStopwatchRecord,
  getViewerElapsedMs,
  isLiveStopwatchRecordExpired,
  LIVE_STOPWATCH_MAX_ELAPSED_MS,
  parseLiveStopwatchSnapshot,
  parseLiveStopwatchUpdate,
  toLiveStopwatchSnapshot,
  type LiveStopwatchUpdate,
} from "./live-stopwatch";
import { createLiveCountdownRecord, LIVE_SHARE_RETENTION_MS } from "./live-countdown";
import {
  isLiveShareRecordExpired,
  isStoredLiveShareRecord,
  parseLiveShareSnapshot,
  toLiveShareSnapshot,
} from "./live-share-record";
import { createFileLiveShareStore } from "./live-share-store";

const ID = "AAAAAAAAAAAAAAAAAAAAAA";
const T0 = 1_800_000_000_000;
const upd = (status: LiveStopwatchUpdate["status"], elapsedMs: number, revision: number): LiveStopwatchUpdate => ({
  status,
  elapsedMs,
  revision,
});
const record = (update = upd("running", 5000, 1), now = T0) =>
  createLiveStopwatchRecord({ id: ID, ownerTokenHash: "ab", update, serverNow: now });

describe("parseLiveStopwatchUpdate", () => {
  it("accepts valid bodies and forces idle to zero", () => {
    expect(parseLiveStopwatchUpdate({ status: "running", elapsedMs: 1234 }, { requireRevision: false })).toEqual({
      ok: true,
      value: { status: "running", elapsedMs: 1234, revision: 1 },
    });
    expect(parseLiveStopwatchUpdate({ status: "idle", elapsedMs: 999, revision: 3 }, { requireRevision: true })).toEqual({
      ok: true,
      value: { status: "idle", elapsedMs: 0, revision: 3 },
    });
  });

  it.each([
    [null],
    [{ status: "completed", elapsedMs: 0 }],
    [{ status: "running", elapsedMs: -1 }],
    [{ status: "running", elapsedMs: 1.5 }],
    [{ status: "running", elapsedMs: LIVE_STOPWATCH_MAX_ELAPSED_MS + 1 }],
    [{ status: "running", elapsedMs: "10" }],
  ])("rejects %j", (body) => {
    expect(parseLiveStopwatchUpdate(body, { requireRevision: false }).ok).toBe(false);
  });

  it("requires a revision on update", () => {
    expect(parseLiveStopwatchUpdate({ status: "paused", elapsedMs: 1 }, { requireRevision: true }).ok).toBe(false);
  });

  it("only shares a started stopwatch", () => {
    expect(canCreateLiveStopwatchShare(upd("running", 0, 1))).toBe(true);
    expect(canCreateLiveStopwatchShare(upd("paused", 10, 1))).toBe(true);
    expect(canCreateLiveStopwatchShare(upd("idle", 0, 1))).toBe(false);
  });
});

describe("server-clock stopwatch", () => {
  it("counts up from the server-clock anchor; a refresh (new snapshot) never resets it", () => {
    const r = record(upd("running", 5000, 1));
    expect(toLiveStopwatchSnapshot(r, T0)).toMatchObject({ status: "running", elapsedMs: 5000, runningSince: T0 });
    // Owner tab gone; the viewer refreshes an hour later.
    expect(toLiveStopwatchSnapshot(r, T0 + 3_600_000).elapsedMs).toBe(5000 + 3_600_000);
  });

  it("pause freezes, resume continues, reset returns to zero and keeps the share, restart counts again", () => {
    let r = record(upd("running", 0, 1));
    const paused = applyLiveStopwatchUpdate(r, upd("paused", 10_000, 2), T0 + 10_000);
    if (!paused.ok) throw new Error("expected ok");
    r = paused.record;
    expect(toLiveStopwatchSnapshot(r, T0 + 99_000)).toMatchObject({ status: "paused", elapsedMs: 10_000, runningSince: null });

    const resumed = applyLiveStopwatchUpdate(r, upd("running", 10_000, 3), T0 + 100_000);
    if (!resumed.ok) throw new Error("expected ok");
    r = resumed.record;
    expect(toLiveStopwatchSnapshot(r, T0 + 105_000).elapsedMs).toBe(15_000);

    const pausedAgain = applyLiveStopwatchUpdate(r, upd("paused", 15_000, 4), T0 + 105_000);
    if (!pausedAgain.ok) throw new Error("expected ok");
    const reset = applyLiveStopwatchUpdate(pausedAgain.record, upd("idle", 15_000, 5), T0 + 106_000);
    if (!reset.ok) throw new Error("expected ok");
    expect(toLiveStopwatchSnapshot(reset.record, T0 + 200_000)).toMatchObject({ status: "idle", elapsedMs: 0 });
    expect(reset.record.id).toBe(ID);

    const restarted = applyLiveStopwatchUpdate(reset.record, upd("running", 0, 6), T0 + 300_000);
    if (!restarted.ok) throw new Error("expected ok");
    expect(toLiveStopwatchSnapshot(restarted.record, T0 + 302_000).elapsedMs).toBe(2000);
  });

  it("refuses stale or duplicate revisions", () => {
    const r = { ...record(), revision: 4 };
    expect(applyLiveStopwatchUpdate(r, upd("paused", 1, 4), T0)).toEqual({ ok: false, reason: "stale-revision" });
    expect(applyLiveStopwatchUpdate(r, upd("paused", 1, 3), T0)).toEqual({ ok: false, reason: "stale-revision" });
  });

  it("expires after the retention window since its last update", () => {
    const r = record();
    expect(isLiveStopwatchRecordExpired(r, T0 + LIVE_SHARE_RETENTION_MS)).toBe(false);
    expect(isLiveStopwatchRecordExpired(r, T0 + LIVE_SHARE_RETENTION_MS + 1)).toBe(true);
  });

  it("never exposes the owner token hash or laps", () => {
    const keys = Object.keys(toLiveStopwatchSnapshot(record(), T0));
    expect(keys).not.toContain("ownerTokenHash");
    expect(keys.filter((key) => /^laps?$/i.test(key))).toEqual([]);
    expect(keys.sort()).toEqual(["accumulatedMs", "elapsedMs", "id", "runningSince", "serverNow", "status", "timerType", "updatedAt"]);
  });
});

describe("viewer", () => {
  it("renders elapsed correctly on a skewed device clock", () => {
    const snapshot = toLiveStopwatchSnapshot(record(upd("running", 5000, 1)), T0);
    const offset = 7000; // device 7s behind the server
    expect(getViewerElapsedMs(snapshot, T0 - offset + 3000, offset)).toBe(8000);
  });

  it("round-trips and rejects malformed snapshots", () => {
    const snapshot = toLiveStopwatchSnapshot(record(), T0 + 1000);
    expect(parseLiveStopwatchSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual({ ok: true, value: snapshot });
    expect(parseLiveStopwatchSnapshot({ ...snapshot, runningSince: null }).ok).toBe(false);
    expect(parseLiveStopwatchSnapshot({ ...snapshot, timerType: "countdown" }).ok).toBe(false);
  });
});

describe("record-kind dispatch", () => {
  const countdown = createLiveCountdownRecord({
    id: ID,
    ownerTokenHash: "ab",
    update: { status: "running", durationMs: 60_000, remainingMs: 60_000, revision: 1 },
    serverNow: T0,
  });

  it("produces and parses the right snapshot for each kind", () => {
    const sw = toLiveShareSnapshot(record(), T0);
    const cd = toLiveShareSnapshot(countdown, T0);
    expect(sw.timerType).toBe("stopwatch");
    expect(cd.timerType).toBe("countdown");
    expect(parseLiveShareSnapshot(JSON.parse(JSON.stringify(sw)))).toEqual({ ok: true, value: sw });
    expect(parseLiveShareSnapshot(JSON.parse(JSON.stringify(cd)))).toEqual({ ok: true, value: cd });
  });

  it("recognises both stored kinds and applies each kind's expiry", () => {
    expect(isStoredLiveShareRecord(record())).toBe(true);
    expect(isStoredLiveShareRecord(countdown)).toBe(true);
    expect(isStoredLiveShareRecord({ ...countdown, kind: "other" })).toBe(false);
    // A countdown ending in 60s is kept 24h past its end; a stopwatch 24h past its last update.
    expect(isLiveShareRecordExpired(countdown, T0 + LIVE_SHARE_RETENTION_MS + 30_000)).toBe(false);
    expect(isLiveShareRecordExpired(record(), T0 + LIVE_SHARE_RETENTION_MS + 30_000)).toBe(true);
  });
});

describe("file store with stopwatch records", () => {
  let directory: string;
  beforeEach(async () => {
    directory = await mkdtemp(path.join(tmpdir(), "igniwatch-live-stopwatch-"));
  });
  afterEach(async () => {
    await rm(directory, { recursive: true, force: true });
  });

  it("persists and reads back a stopwatch record across store instances", async () => {
    const r = record();
    await createFileLiveShareStore(directory).create(r);
    expect(await createFileLiveShareStore(directory).get(ID, T0 + 1000)).toEqual(r);
  });
});
