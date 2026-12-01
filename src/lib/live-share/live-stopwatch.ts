/**
 * Live Stopwatch sharing — framework-independent domain model, the
 * count-up sibling of live-countdown.ts. Same discipline: the owner never
 * sends its own wall-clock timestamps, only "elapsed ms right now"; the
 * server pins a running stopwatch to its own clock as
 * `accumulatedMs + (t - runningSince)`. The viewer renders locally from
 * that anchor (with its measured server-clock offset), so refreshing the
 * viewer — or the owner tab closing — never resets or skews the
 * stopwatch. Laps are never shared; they stay on the owner's device.
 */
import {
  isValidLiveShareId,
  LIVE_SHARE_RETENTION_MS,
  type ParseResult,
} from "./live-countdown";

export type LiveStopwatchStatus = "idle" | "running" | "paused";
const STATUSES: readonly LiveStopwatchStatus[] = ["idle", "running", "paused"];

/** Generous ceiling for a shared stopwatch's elapsed time (30 days). */
export const LIVE_STOPWATCH_MAX_ELAPSED_MS = 30 * 24 * 60 * 60 * 1000;

/** What the owner sends on create (POST, with `timerType: "stopwatch"`) and update (PUT). */
export type LiveStopwatchUpdate = {
  status: LiveStopwatchStatus;
  /** Elapsed time as measured by the owner at send time. */
  elapsedMs: number;
  revision: number;
};

export type LiveStopwatchState = {
  status: LiveStopwatchStatus;
  /** Elapsed time at `runningSince` (running), or the frozen elapsed time (paused/idle). */
  accumulatedMs: number;
  /** Server-clock instant the current running segment is anchored to. Set only while running. */
  runningSince: number | null;
};

export type LiveStopwatchRecord = {
  id: string;
  kind: "stopwatch";
  timerType: "stopwatch";
  /** SHA-256 (hex) of the owner token — the token itself is never stored. */
  ownerTokenHash: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  state: LiveStopwatchState;
};

export type LiveStopwatchSnapshot = {
  id: string;
  timerType: "stopwatch";
  status: LiveStopwatchStatus;
  /** Elapsed at `serverNow`. */
  elapsedMs: number;
  accumulatedMs: number;
  runningSince: number | null;
  serverNow: number;
  updatedAt: number;
};

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
const isInt = (value: unknown): value is number => typeof value === "number" && Number.isSafeInteger(value);
const isStatus = (value: unknown): value is LiveStopwatchStatus =>
  typeof value === "string" && (STATUSES as readonly string[]).includes(value);

/** Validates an untrusted create/update body. `requireRevision` is false for create (server assigns 1). */
export function parseLiveStopwatchUpdate(
  input: unknown,
  { requireRevision }: { requireRevision: boolean },
): ParseResult<LiveStopwatchUpdate> {
  if (!isRecordLike(input)) return { ok: false, error: "Body must be a JSON object." };
  const { status, elapsedMs, revision } = input;
  if (!isStatus(status)) return { ok: false, error: "Invalid status." };
  if (!isInt(elapsedMs) || elapsedMs < 0 || elapsedMs > LIVE_STOPWATCH_MAX_ELAPSED_MS) {
    return { ok: false, error: "Invalid elapsedMs." };
  }
  let parsedRevision = 1;
  if (requireRevision || revision !== undefined) {
    if (!isInt(revision) || revision < 1) return { ok: false, error: "Invalid revision." };
    parsedRevision = revision;
  }
  // Idle always means zero — a reset never carries leftover time.
  return { ok: true, value: { status, elapsedMs: status === "idle" ? 0 : elapsedMs, revision: parsedRevision } };
}

/** A stopwatch can only be shared once it has started (running or paused). */
export function canCreateLiveStopwatchShare(update: LiveStopwatchUpdate): boolean {
  return update.status === "running" || update.status === "paused";
}

export function toLiveStopwatchState(update: LiveStopwatchUpdate, serverNow: number): LiveStopwatchState {
  if (update.status === "running") return { status: "running", accumulatedMs: update.elapsedMs, runningSince: serverNow };
  return { status: update.status, accumulatedMs: update.status === "idle" ? 0 : update.elapsedMs, runningSince: null };
}

export function createLiveStopwatchRecord(params: {
  id: string;
  ownerTokenHash: string;
  update: LiveStopwatchUpdate;
  serverNow: number;
}): LiveStopwatchRecord {
  return {
    id: params.id,
    kind: "stopwatch",
    timerType: "stopwatch",
    ownerTokenHash: params.ownerTokenHash,
    createdAt: params.serverNow,
    updatedAt: params.serverNow,
    revision: 1,
    state: toLiveStopwatchState(params.update, params.serverNow),
  };
}

export type ApplyStopwatchUpdateResult =
  | { ok: true; record: LiveStopwatchRecord }
  | { ok: false; reason: "stale-revision" };

/** Pause / resume / reset / start-again. Reset keeps the share (status idle, zero). */
export function applyLiveStopwatchUpdate(
  record: LiveStopwatchRecord,
  update: LiveStopwatchUpdate,
  serverNow: number,
): ApplyStopwatchUpdateResult {
  if (update.revision <= record.revision) return { ok: false, reason: "stale-revision" };
  return {
    ok: true,
    record: { ...record, updatedAt: serverNow, revision: update.revision, state: toLiveStopwatchState(update, serverNow) },
  };
}

/**
 * Kept for the standard retention window after its last update. A
 * stopwatch has no scheduled end, so a share left running with nobody
 * updating it expires 24h after its last change.
 */
export function isLiveStopwatchRecordExpired(record: LiveStopwatchRecord, serverNow: number): boolean {
  return serverNow - record.updatedAt > LIVE_SHARE_RETENTION_MS;
}

export function toLiveStopwatchSnapshot(record: LiveStopwatchRecord, serverNow: number): LiveStopwatchSnapshot {
  const { state } = record;
  const elapsedMs =
    state.status === "running" && state.runningSince !== null
      ? state.accumulatedMs + Math.max(0, serverNow - state.runningSince)
      : state.accumulatedMs;
  return {
    id: record.id,
    timerType: "stopwatch",
    status: state.status,
    elapsedMs,
    accumulatedMs: state.accumulatedMs,
    runningSince: state.status === "running" ? state.runningSince : null,
    serverNow,
    updatedAt: record.updatedAt,
  };
}

export function parseLiveStopwatchSnapshot(input: unknown): ParseResult<LiveStopwatchSnapshot> {
  if (!isRecordLike(input)) return { ok: false, error: "Snapshot must be an object." };
  const { id, timerType, status, elapsedMs, accumulatedMs, runningSince, serverNow, updatedAt } = input;
  if (typeof id !== "string" || !isValidLiveShareId(id)) return { ok: false, error: "Invalid id." };
  if (timerType !== "stopwatch") return { ok: false, error: "Not a stopwatch snapshot." };
  if (!isStatus(status)) return { ok: false, error: "Invalid status." };
  if (!isInt(elapsedMs) || elapsedMs < 0) return { ok: false, error: "Invalid elapsedMs." };
  if (!isInt(accumulatedMs) || accumulatedMs < 0) return { ok: false, error: "Invalid accumulatedMs." };
  if (!(runningSince === null || isInt(runningSince))) return { ok: false, error: "Invalid runningSince." };
  if (status === "running" && runningSince === null) return { ok: false, error: "Running snapshot missing runningSince." };
  if (!isInt(serverNow) || !isInt(updatedAt)) return { ok: false, error: "Invalid timestamps." };
  return {
    ok: true,
    value: { id, timerType, status, elapsedMs, accumulatedMs, runningSince: runningSince as number | null, serverNow, updatedAt },
  };
}

/** Elapsed for the viewer at its own local time (`offsetMs` = server − local clock). */
export function getViewerElapsedMs(snapshot: LiveStopwatchSnapshot, localNow: number, offsetMs: number): number {
  if (snapshot.status === "running" && snapshot.runningSince !== null) {
    return snapshot.accumulatedMs + Math.max(0, localNow + offsetMs - snapshot.runningSince);
  }
  return snapshot.accumulatedMs;
}
