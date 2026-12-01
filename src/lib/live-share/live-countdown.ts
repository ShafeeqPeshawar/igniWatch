/**
 * Live Countdown sharing — framework-independent domain model (no React,
 * no DOM, no Node APIs), shared by the API route handlers, the server
 * store, the originating Countdown Timer, and the read-only viewer.
 *
 * Time model, mirroring src/lib/timing/countdown.ts's own discipline:
 * remaining time is always *derived* from a deadline, never accumulated.
 *
 * - The originating device never sends its own wall-clock timestamps. It
 *   sends `remainingMs` (measured against its own clock at send time) and
 *   the **server** turns a running countdown into `endsAt` on the server's
 *   clock. A skewed desktop clock therefore can't skew the shared timer.
 * - Every public snapshot carries `serverNow`. The viewer estimates its
 *   own offset from the server clock (see `pickClockOffset`) and renders
 *   locally, frame by frame, from `endsAt` — polling only picks up
 *   *changes* (pause/resume/reset), it is never what makes the time move.
 * - A paused/configuring/completed countdown stores a fixed `remainingMs`
 *   and no `endsAt`.
 */

import type { CountdownStatus } from "@/lib/timing/countdown";

export const LIVE_COUNTDOWN_STATUSES: readonly CountdownStatus[] = [
  "configuring",
  "running",
  "paused",
  "completed",
];

/** Matches the Countdown Timer's own duration editor ceiling (23:59:59), with headroom. */
export const LIVE_COUNTDOWN_MAX_DURATION_MS = 24 * 60 * 60 * 1000;
export const LIVE_COUNTDOWN_MIN_DURATION_MS = 1000;

/**
 * How long a share is kept after it last mattered — the later of its
 * last update and (if running) its finish time. After that it reads as
 * "not found" and is deleted.
 */
export const LIVE_SHARE_RETENTION_MS = 24 * 60 * 60 * 1000;

/** Viewer poll cadence while the page is visible. */
export const LIVE_SHARE_POLL_INTERVAL_MS = 4000;

/** Requests larger than this are rejected before parsing. */
export const LIVE_SHARE_MAX_BODY_BYTES = 2048;

/** 16 random bytes, base64url — 22 chars. */
const SHARE_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

export function isValidLiveShareId(id: string): boolean {
  return SHARE_ID_PATTERN.test(id);
}

/** What the originating device sends on create (POST) and update (PUT). */
export type LiveCountdownUpdate = {
  status: CountdownStatus;
  durationMs: number;
  /** Remaining time as measured by the sender at send time. */
  remainingMs: number;
  /** Strictly increasing per share; stale updates are rejected. Optional on create. */
  revision: number;
};

/** The server's stored timer state. */
export type LiveCountdownState = {
  status: CountdownStatus;
  durationMs: number;
  /** Server-clock epoch ms the countdown reaches zero. Set only while running. */
  endsAt: number | null;
  /** Authoritative remaining time whenever not running. */
  remainingMs: number;
};

export type LiveCountdownRecord = {
  id: string;
  kind: "countdown";
  /** SHA-256 (hex) of the owner token — the token itself is never stored. */
  ownerTokenHash: string;
  createdAt: number;
  updatedAt: number;
  revision: number;
  state: LiveCountdownState;
};

/** The only shape ever returned to a viewer — no owner token hash, no internals. */
export type LiveCountdownSnapshot = {
  id: string;
  status: CountdownStatus;
  durationMs: number;
  endsAt: number | null;
  /** Remaining at `serverNow`. */
  remainingMs: number;
  serverNow: number;
  updatedAt: number;
};

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

function isRecordLike(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStatus(value: unknown): value is CountdownStatus {
  return typeof value === "string" && (LIVE_COUNTDOWN_STATUSES as readonly string[]).includes(value);
}

function isFiniteInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value);
}

/**
 * Validates an untrusted create/update body. `requireRevision` is false
 * for create (the server assigns revision 1).
 */
export function parseLiveCountdownUpdate(
  input: unknown,
  { requireRevision }: { requireRevision: boolean },
): ParseResult<LiveCountdownUpdate> {
  if (!isRecordLike(input)) return { ok: false, error: "Body must be a JSON object." };
  const { status, durationMs, remainingMs, revision } = input;

  if (!isStatus(status)) return { ok: false, error: "Invalid status." };
  if (
    !isFiniteInteger(durationMs) ||
    durationMs < LIVE_COUNTDOWN_MIN_DURATION_MS ||
    durationMs > LIVE_COUNTDOWN_MAX_DURATION_MS
  ) {
    return { ok: false, error: "Invalid durationMs." };
  }
  if (!isFiniteInteger(remainingMs) || remainingMs < 0 || remainingMs > durationMs) {
    return { ok: false, error: "Invalid remainingMs." };
  }

  let parsedRevision = 1;
  if (requireRevision || revision !== undefined) {
    if (!isFiniteInteger(revision) || revision < 1) return { ok: false, error: "Invalid revision." };
    parsedRevision = revision;
  }

  return { ok: true, value: { status, durationMs, remainingMs, revision: parsedRevision } };
}

/** Converts a sender's update into server-clock state. */
export function toLiveCountdownState(update: LiveCountdownUpdate, serverNow: number): LiveCountdownState {
  if (update.status === "running") {
    if (update.remainingMs <= 0) {
      return { status: "completed", durationMs: update.durationMs, endsAt: null, remainingMs: 0 };
    }
    return {
      status: "running",
      durationMs: update.durationMs,
      endsAt: serverNow + update.remainingMs,
      remainingMs: update.remainingMs,
    };
  }
  return {
    status: update.status,
    durationMs: update.durationMs,
    endsAt: null,
    remainingMs: update.status === "completed" ? 0 : update.remainingMs,
  };
}

export function createLiveCountdownRecord(params: {
  id: string;
  ownerTokenHash: string;
  update: LiveCountdownUpdate;
  serverNow: number;
}): LiveCountdownRecord {
  return {
    id: params.id,
    kind: "countdown",
    ownerTokenHash: params.ownerTokenHash,
    createdAt: params.serverNow,
    updatedAt: params.serverNow,
    revision: 1,
    state: toLiveCountdownState(params.update, params.serverNow),
  };
}

export type ApplyUpdateResult =
  | { ok: true; record: LiveCountdownRecord }
  | { ok: false; reason: "stale-revision" };

/** Applies an owner update; an equal-or-older revision is refused (out-of-order delivery). */
export function applyLiveCountdownUpdate(
  record: LiveCountdownRecord,
  update: LiveCountdownUpdate,
  serverNow: number,
): ApplyUpdateResult {
  if (update.revision <= record.revision) return { ok: false, reason: "stale-revision" };
  return {
    ok: true,
    record: {
      ...record,
      updatedAt: serverNow,
      revision: update.revision,
      state: toLiveCountdownState(update, serverNow),
    },
  };
}

/** Expired records are treated as non-existent and deleted. */
export function isLiveCountdownRecordExpired(record: LiveCountdownRecord, serverNow: number): boolean {
  const lastRelevantAt = Math.max(record.updatedAt, record.state.endsAt ?? 0);
  return serverNow - lastRelevantAt > LIVE_SHARE_RETENTION_MS;
}

/**
 * The public view of a record at `serverNow`. A running countdown whose
 * deadline has passed is reported as completed — the server needs no
 * timer of its own for that, which is what lets a countdown "finish"
 * correctly after the originating tab has closed.
 */
export function toLiveCountdownSnapshot(record: LiveCountdownRecord, serverNow: number): LiveCountdownSnapshot {
  const { state } = record;
  const base = { id: record.id, durationMs: state.durationMs, serverNow, updatedAt: record.updatedAt };

  if (state.status === "running" && state.endsAt !== null) {
    if (serverNow >= state.endsAt) {
      return { ...base, status: "completed", endsAt: state.endsAt, remainingMs: 0 };
    }
    return { ...base, status: "running", endsAt: state.endsAt, remainingMs: state.endsAt - serverNow };
  }
  return { ...base, status: state.status, endsAt: null, remainingMs: state.remainingMs };
}

/** Validates a snapshot received by the viewer (the server is trusted, but the network isn't a type system). */
export function parseLiveCountdownSnapshot(input: unknown): ParseResult<LiveCountdownSnapshot> {
  if (!isRecordLike(input)) return { ok: false, error: "Snapshot must be an object." };
  const { id, status, durationMs, endsAt, remainingMs, serverNow, updatedAt } = input;
  if (typeof id !== "string" || !isValidLiveShareId(id)) return { ok: false, error: "Invalid id." };
  if (!isStatus(status)) return { ok: false, error: "Invalid status." };
  if (!isFiniteInteger(durationMs) || durationMs <= 0) return { ok: false, error: "Invalid durationMs." };
  if (!(endsAt === null || isFiniteInteger(endsAt))) return { ok: false, error: "Invalid endsAt." };
  if (status === "running" && endsAt === null) return { ok: false, error: "Running snapshot missing endsAt." };
  if (!isFiniteInteger(remainingMs) || remainingMs < 0) return { ok: false, error: "Invalid remainingMs." };
  if (!isFiniteInteger(serverNow)) return { ok: false, error: "Invalid serverNow." };
  if (!isFiniteInteger(updatedAt)) return { ok: false, error: "Invalid updatedAt." };
  return { ok: true, value: { id, status, durationMs, endsAt, remainingMs, serverNow, updatedAt } };
}

/** One clock-offset measurement: `offsetMs` = server clock − local clock. */
export type ClockOffsetSample = { offsetMs: number; roundTripMs: number };

/**
 * Estimates server − local clock offset from one poll, assuming the
 * server read its clock halfway through the round trip (Cristian's
 * algorithm).
 */
export function measureClockOffset(
  serverNow: number,
  requestStartedAt: number,
  responseReceivedAt: number,
): ClockOffsetSample {
  const roundTripMs = Math.max(0, responseReceivedAt - requestStartedAt);
  return { offsetMs: serverNow - (requestStartedAt + roundTripMs / 2), roundTripMs };
}

/**
 * Keeps the sample with the smallest round trip — its midpoint
 * assumption has the smallest possible error — so the displayed second
 * doesn't jitter with every poll's network latency.
 */
export function pickClockOffset(
  current: ClockOffsetSample | null,
  candidate: ClockOffsetSample,
): ClockOffsetSample {
  if (current === null || candidate.roundTripMs < current.roundTripMs) return candidate;
  return current;
}

/** Remaining time for the viewer at its own local time `localNow`. */
export function getViewerRemainingMs(snapshot: LiveCountdownSnapshot, localNow: number, offsetMs: number): number {
  if (snapshot.status === "running" && snapshot.endsAt !== null) {
    return Math.max(0, snapshot.endsAt - (localNow + offsetMs));
  }
  return snapshot.remainingMs;
}

/** The viewer's own local-clock instant for the server-clock finish time. */
export function getViewerFinishAt(snapshot: LiveCountdownSnapshot, offsetMs: number): number | null {
  if (snapshot.status !== "running" || snapshot.endsAt === null) return null;
  return snapshot.endsAt - offsetMs;
}
