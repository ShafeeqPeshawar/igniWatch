import { describe, expect, it } from "vitest";
import {
  applyLiveCountdownUpdate,
  canCreateLiveShare,
  createLiveCountdownRecord,
  parseLiveCountdownSnapshot,
  parseLiveCountdownUpdate,
  parseLiveTimerType,
  toLiveCountdownSnapshot,
  type LiveCountdownRecord,
  type LiveCountdownUpdate,
} from "./live-countdown";
import { isLongBreakShareable, resolveLongBreakShareInput } from "./pomodoro-long-break";

const ID = "AAAAAAAAAAAAAAAAAAAAAA";
const T0 = 1_800_000_000_000;
const LONG = 15 * 60_000;

const running = (remainingMs: number, revision: number): LiveCountdownUpdate => ({
  status: "running",
  durationMs: LONG,
  remainingMs,
  revision,
});

function longBreakRecord(update: LiveCountdownUpdate = running(LONG, 1)): LiveCountdownRecord {
  return createLiveCountdownRecord({ id: ID, ownerTokenHash: "ab", update, serverNow: T0, timerType: "long-break" });
}

describe("timerType on create", () => {
  it("defaults to countdown, accepts long-break, rejects anything else", () => {
    expect(parseLiveTimerType({})).toEqual({ ok: true, value: "countdown" });
    expect(parseLiveTimerType({ timerType: "long-break" })).toEqual({ ok: true, value: "long-break" });
    expect(parseLiveTimerType({ timerType: "focus" }).ok).toBe(false);
  });

  it("only allows a long break to be shared while running or paused", () => {
    const base = { durationMs: LONG, remainingMs: LONG, revision: 1 };
    expect(canCreateLiveShare("long-break", { ...base, status: "running" })).toBe(true);
    expect(canCreateLiveShare("long-break", { ...base, status: "paused" })).toBe(true);
    expect(canCreateLiveShare("long-break", { ...base, status: "configuring" })).toBe(false);
    expect(canCreateLiveShare("long-break", { ...base, status: "completed", remainingMs: 0 })).toBe(false);
    expect(canCreateLiveShare("countdown", { ...base, status: "configuring" })).toBe(true);
  });

  it("snapshots carry the type; legacy records without one read as countdown", () => {
    expect(toLiveCountdownSnapshot(longBreakRecord(), T0).timerType).toBe("long-break");
    const legacy = { ...longBreakRecord() } as Partial<LiveCountdownRecord>;
    delete legacy.timerType;
    expect(toLiveCountdownSnapshot(legacy as LiveCountdownRecord, T0).timerType).toBe("countdown");
  });
});

describe("long-break lifecycle on the server", () => {
  it("pause and resume update it like a countdown", () => {
    const paused = applyLiveCountdownUpdate(
      longBreakRecord(),
      { status: "paused", durationMs: LONG, remainingMs: 600_000, revision: 2 },
      T0 + 300_000,
    );
    expect(paused.ok && toLiveCountdownSnapshot(paused.record, T0 + 999_000)).toMatchObject({ status: "paused", remainingMs: 600_000 });
    if (!paused.ok) return;
    const resumed = applyLiveCountdownUpdate(paused.record, running(600_000, 3), T0 + 1_000_000);
    expect(resumed.ok && resumed.record.state.endsAt).toBe(T0 + 1_600_000);
  });

  it("reaches its scheduled end on its own (owner gone): completed, not early", () => {
    expect(toLiveCountdownSnapshot(longBreakRecord(), T0 + LONG)).toMatchObject({ status: "completed", endedEarly: false, remainingMs: 0 });
  });

  it("records an early end (skip / end session) from the owner", () => {
    const parsed = parseLiveCountdownUpdate(
      { status: "completed", durationMs: LONG, remainingMs: 0, revision: 2, endedEarly: true },
      { requireRevision: true },
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    const ended = applyLiveCountdownUpdate(longBreakRecord(), parsed.value, T0 + 60_000);
    expect(ended.ok && toLiveCountdownSnapshot(ended.record, T0 + 61_000)).toMatchObject({ status: "completed", endedEarly: true });
  });

  it("is terminal once ended by the owner: the next Pomodoro phase can't overwrite it", () => {
    const ended = applyLiveCountdownUpdate(
      longBreakRecord(),
      { status: "completed", durationMs: LONG, remainingMs: 0, revision: 2, endedEarly: true },
      T0 + 1000,
    );
    if (!ended.ok) throw new Error("expected ok");
    expect(applyLiveCountdownUpdate(ended.record, running(LONG, 3), T0 + 2000)).toEqual({ ok: false, reason: "ended" });
  });

  it("is terminal once its deadline has passed, even if the owner never reported it", () => {
    expect(applyLiveCountdownUpdate(longBreakRecord(), running(LONG, 2), T0 + LONG + 1)).toEqual({ ok: false, reason: "ended" });
  });

  it("never goes back to configuring", () => {
    expect(
      applyLiveCountdownUpdate(longBreakRecord(), { status: "configuring", durationMs: LONG, remainingMs: LONG, revision: 2 }, T0 + 1000),
    ).toEqual({ ok: false, reason: "invalid-for-type" });
  });

  it("leaves countdown behaviour unchanged (reset and restart after completion still allowed)", () => {
    const countdown = createLiveCountdownRecord({ id: ID, ownerTokenHash: "ab", update: running(1000, 1), serverNow: T0 });
    const reset = applyLiveCountdownUpdate(countdown, { status: "configuring", durationMs: LONG, remainingMs: LONG, revision: 2 }, T0 + 5000);
    expect(reset.ok).toBe(true);
    expect(applyLiveCountdownUpdate(countdown, running(LONG, 2), T0 + 5000).ok).toBe(true);
  });

  it("only reports endedEarly with completed", () => {
    const parsed = parseLiveCountdownUpdate(
      { status: "paused", durationMs: LONG, remainingMs: 5, revision: 2, endedEarly: true },
      { requireRevision: true },
    );
    if (!parsed.ok) throw new Error("expected ok");
    const applied = applyLiveCountdownUpdate(longBreakRecord(), parsed.value, T0 + 1);
    expect(applied.ok && toLiveCountdownSnapshot(applied.record, T0 + 2).endedEarly).toBe(false);
  });

  it("round-trips long-break snapshots through the viewer parser", () => {
    const snapshot = toLiveCountdownSnapshot(longBreakRecord(), T0 + 1000);
    expect(parseLiveCountdownSnapshot(JSON.parse(JSON.stringify(snapshot)))).toEqual({ ok: true, value: snapshot });
    expect(parseLiveCountdownSnapshot({ ...snapshot, timerType: "focus" }).ok).toBe(false);
  });
});

describe("Pomodoro → shared long break mapping", () => {
  const source = (status: Parameters<typeof isLongBreakShareable>[0], phase: Parameters<typeof isLongBreakShareable>[1]) => ({
    status,
    phase,
    longBreakMs: LONG,
    targetEndAt: status === "running" ? T0 + 60_000 : null,
    remainingMs: 60_000,
  });

  it("is shareable only during a running or paused long break", () => {
    expect(isLongBreakShareable("running", "long-break")).toBe(true);
    expect(isLongBreakShareable("paused", "long-break")).toBe(true);
    expect(isLongBreakShareable("awaiting-start", "long-break")).toBe(false);
    expect(isLongBreakShareable("completed", "long-break")).toBe(false);
    expect(isLongBreakShareable("running", "short-break")).toBe(false);
    expect(isLongBreakShareable("running", "focus")).toBe(false);
  });

  it("mirrors a running or paused long break", () => {
    expect(resolveLongBreakShareInput(source("running", "long-break"), false)).toEqual({
      status: "running",
      durationMs: LONG,
      targetEndAt: T0 + 60_000,
      remainingMs: 60_000,
      endedEarly: false,
    });
    expect(resolveLongBreakShareInput(source("paused", "long-break"), false)).toMatchObject({ status: "paused", targetEndAt: null });
  });

  it.each([
    ["completed", "long-break"],
    ["configuring", "focus"],
    ["running", "focus"],
    ["awaiting-start", "focus"],
  ] as const)("maps %s/%s (break over, desktop moved on) to completed — never the next phase", (status, phase) => {
    expect(resolveLongBreakShareInput(source(status, phase), false)).toEqual({
      status: "completed",
      durationMs: LONG,
      targetEndAt: null,
      remainingMs: 0,
      endedEarly: false,
    });
  });

  it("passes through the owner's early-end flag", () => {
    expect(resolveLongBreakShareInput(source("configuring", "focus"), true).endedEarly).toBe(true);
  });
});
