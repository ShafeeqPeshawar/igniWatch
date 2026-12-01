import { describe, expect, it } from "vitest";
import {
  applyLiveCountdownUpdate,
  createLiveCountdownRecord,
  getViewerFinishAt,
  getViewerRemainingMs,
  isLiveCountdownRecordExpired,
  isValidLiveShareId,
  LIVE_SHARE_RETENTION_MS,
  measureClockOffset,
  parseLiveCountdownSnapshot,
  parseLiveCountdownUpdate,
  pickClockOffset,
  toLiveCountdownSnapshot,
  type LiveCountdownUpdate,
} from "./live-countdown";

const ID = "AAAAAAAAAAAAAAAAAAAAAA";
const T0 = 1_800_000_000_000;

function running(remainingMs: number, revision = 1): LiveCountdownUpdate {
  return { status: "running", durationMs: 300_000, remainingMs, revision };
}

function record(update: LiveCountdownUpdate, now = T0) {
  return createLiveCountdownRecord({ id: ID, ownerTokenHash: "ab", update, serverNow: now });
}

describe("isValidLiveShareId", () => {
  it("accepts 22-char base64url and rejects anything else", () => {
    expect(isValidLiveShareId(ID)).toBe(true);
    expect(isValidLiveShareId("abc")).toBe(false);
    expect(isValidLiveShareId("../../etc/passwd/aaaaaaa")).toBe(false);
    expect(isValidLiveShareId("AAAAAAAAAAAAAAAAAAAAA.")).toBe(false);
  });
});

describe("parseLiveCountdownUpdate", () => {
  it("accepts a valid update and defaults revision on create", () => {
    const result = parseLiveCountdownUpdate(
      { status: "paused", durationMs: 60_000, remainingMs: 30_000 },
      { requireRevision: false },
    );
    expect(result).toEqual({
      ok: true,
      value: { status: "paused", durationMs: 60_000, remainingMs: 30_000, revision: 1, endedEarly: false },
    });
  });

  it("requires a revision for updates", () => {
    expect(parseLiveCountdownUpdate({ status: "paused", durationMs: 60_000, remainingMs: 1 }, { requireRevision: true }).ok).toBe(false);
  });

  it.each([
    [null],
    [[]],
    [{ status: "exploded", durationMs: 60_000, remainingMs: 0 }],
    [{ status: "paused", durationMs: 10, remainingMs: 0 }],
    [{ status: "paused", durationMs: 25 * 3_600_000, remainingMs: 0 }],
    [{ status: "paused", durationMs: 60_000, remainingMs: 60_001 }],
    [{ status: "paused", durationMs: 60_000, remainingMs: -1 }],
    [{ status: "paused", durationMs: 60_000, remainingMs: 1.5 }],
    [{ status: "paused", durationMs: "60000", remainingMs: 1 }],
    [{ status: "paused", durationMs: 60_000, remainingMs: 1, revision: 0 }],
  ])("rejects %j", (input) => {
    expect(parseLiveCountdownUpdate(input, { requireRevision: false }).ok).toBe(false);
  });
});

describe("server-clock state", () => {
  it("pins a running countdown to endsAt on the server clock", () => {
    const r = record(running(120_000));
    expect(r.state).toEqual({ status: "running", durationMs: 300_000, endsAt: T0 + 120_000, remainingMs: 120_000 });
    expect(r.revision).toBe(1);
  });

  it("stores a fixed remaining time while paused", () => {
    const r = record({ status: "paused", durationMs: 300_000, remainingMs: 42_000, revision: 1 });
    expect(r.state.endsAt).toBeNull();
    const snapshot = toLiveCountdownSnapshot(r, T0 + 10 * 60_000);
    expect(snapshot.status).toBe("paused");
    expect(snapshot.remainingMs).toBe(42_000);
  });

  it("treats a running update with nothing remaining as completed", () => {
    expect(record(running(0)).state.status).toBe("completed");
  });

  it("derives remaining from endsAt and completes on its own after the deadline (owner tab gone)", () => {
    const r = record(running(60_000));
    expect(toLiveCountdownSnapshot(r, T0 + 20_000)).toMatchObject({ status: "running", remainingMs: 40_000, endsAt: T0 + 60_000 });
    expect(toLiveCountdownSnapshot(r, T0 + 60_000)).toMatchObject({ status: "completed", remainingMs: 0 });
    expect(toLiveCountdownSnapshot(r, T0 + 3_600_000)).toMatchObject({ status: "completed", remainingMs: 0 });
  });

  it("never exposes the owner token hash in a snapshot", () => {
    expect(JSON.stringify(toLiveCountdownSnapshot(record(running(1000)), T0))).not.toContain("ownerTokenHash");
  });
});

describe("applyLiveCountdownUpdate", () => {
  it("applies pause → resume → reset with increasing revisions", () => {
    let r = record(running(60_000));
    const paused = applyLiveCountdownUpdate(r, { status: "paused", durationMs: 300_000, remainingMs: 50_000, revision: 2 }, T0 + 10_000);
    expect(paused.ok).toBe(true);
    if (!paused.ok) return;
    r = paused.record;
    expect(toLiveCountdownSnapshot(r, T0 + 99_000)).toMatchObject({ status: "paused", remainingMs: 50_000 });

    const resumed = applyLiveCountdownUpdate(r, running(50_000, 3), T0 + 100_000);
    expect(resumed.ok && resumed.record.state.endsAt).toBe(T0 + 150_000);
    if (!resumed.ok) return;

    const reset = applyLiveCountdownUpdate(resumed.record, { status: "configuring", durationMs: 300_000, remainingMs: 300_000, revision: 4 }, T0 + 101_000);
    expect(reset.ok && toLiveCountdownSnapshot(reset.record, T0 + 200_000)).toMatchObject({ status: "configuring", remainingMs: 300_000, endsAt: null });
  });

  it("refuses stale or duplicate revisions (out-of-order delivery)", () => {
    const r = { ...record(running(60_000)), revision: 5 };
    expect(applyLiveCountdownUpdate(r, running(1000, 5), T0)).toEqual({ ok: false, reason: "stale-revision" });
    expect(applyLiveCountdownUpdate(r, running(1000, 4), T0)).toEqual({ ok: false, reason: "stale-revision" });
  });
});

describe("isLiveCountdownRecordExpired", () => {
  it("expires a record only after retention past its last relevant moment", () => {
    const r = record(running(60_000));
    expect(isLiveCountdownRecordExpired(r, T0 + 60_000 + LIVE_SHARE_RETENTION_MS)).toBe(false);
    expect(isLiveCountdownRecordExpired(r, T0 + 60_001 + LIVE_SHARE_RETENTION_MS)).toBe(true);
  });
});

describe("parseLiveCountdownSnapshot", () => {
  it("round-trips a real snapshot", () => {
    const snapshot = toLiveCountdownSnapshot(record(running(60_000)), T0);
    expect(parseLiveCountdownSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual({ ok: true, value: snapshot });
  });

  it("rejects a running snapshot with no endsAt", () => {
    const snapshot = { ...toLiveCountdownSnapshot(record(running(60_000)), T0), endsAt: null };
    expect(parseLiveCountdownSnapshot(snapshot).ok).toBe(false);
  });
});

describe("viewer clock handling", () => {
  it("estimates offset from the round-trip midpoint", () => {
    // Local clock is 5s behind the server; 200ms round trip.
    expect(measureClockOffset(T0 + 5_100, T0, T0 + 200)).toEqual({ offsetMs: 5_000, roundTripMs: 200 });
  });

  it("keeps the lowest-latency sample", () => {
    const fast = { offsetMs: 10, roundTripMs: 50 };
    const slow = { offsetMs: 300, roundTripMs: 900 };
    expect(pickClockOffset(null, slow)).toBe(slow);
    expect(pickClockOffset(slow, fast)).toBe(fast);
    expect(pickClockOffset(fast, slow)).toBe(fast);
  });

  it("renders remaining and finish time correctly on a skewed device", () => {
    const snapshot = toLiveCountdownSnapshot(record(running(60_000)), T0);
    const offset = 5_000; // device clock is 5s behind the server
    const localNow = T0 - offset + 15_000; // 15s after the server's T0
    expect(getViewerRemainingMs(snapshot, localNow, offset)).toBe(45_000);
    expect(getViewerFinishAt(snapshot, offset)).toBe(T0 + 60_000 - offset);
    expect(getViewerRemainingMs(snapshot, localNow + 10 * 60_000, offset)).toBe(0);
  });

  it("uses the fixed remaining time when not running", () => {
    const snapshot = toLiveCountdownSnapshot(
      record({ status: "paused", durationMs: 300_000, remainingMs: 7_000, revision: 1 }),
      T0,
    );
    expect(getViewerRemainingMs(snapshot, T0 + 999_999, 0)).toBe(7_000);
    expect(getViewerFinishAt(snapshot, 0)).toBeNull();
  });
});
