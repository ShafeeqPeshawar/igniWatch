/**
 * The union of every live-share record kind the store holds — countdown
 * (Countdown Timer and Pomodoro long break) and stopwatch — plus the few
 * kind-dispatching helpers the store, routes and viewer share. Pure.
 */
import {
  LIVE_SHARE_RETENTION_MS,
  isLiveCountdownRecordExpired,
  parseLiveCountdownSnapshot,
  toLiveCountdownSnapshot,
  type LiveCountdownRecord,
  type LiveCountdownSnapshot,
  type ParseResult,
} from "./live-countdown";
import {
  isLiveStopwatchRecordExpired,
  parseLiveStopwatchSnapshot,
  toLiveStopwatchSnapshot,
  type LiveStopwatchRecord,
  type LiveStopwatchSnapshot,
} from "./live-stopwatch";

export type LiveShareRecord = LiveCountdownRecord | LiveStopwatchRecord;
export type LiveShareSnapshot = LiveCountdownSnapshot | LiveStopwatchSnapshot;

/** Shape check for a record read back from storage (written by this app, but disk isn't a type system). */
export function isStoredLiveShareRecord(value: unknown): value is LiveShareRecord {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Partial<LiveShareRecord>;
  return (
    typeof record.id === "string" &&
    (record.kind === "countdown" || record.kind === "stopwatch") &&
    typeof record.ownerTokenHash === "string" &&
    typeof record.updatedAt === "number" &&
    typeof record.revision === "number" &&
    typeof record.state === "object" &&
    record.state !== null
  );
}

/**
 * What's left of a share after its owner confirmed Stop sharing. It holds
 * no timer state and no owner token, only enough for the viewer to say
 * "Sharing has ended" instead of "no longer available", including after a
 * refresh. It is kept for `LIVE_SHARE_RETENTION_MS` after the stop, then
 * swept like any expired record.
 */
export type LiveShareTombstone = { id: string; kind: "stopped"; stoppedAt: number };

/** Anything the store can hold under an id. */
export type StoredLiveShareEntry = LiveShareRecord | LiveShareTombstone;

/** Body of the 410 a stopped share's GET returns. */
export const LIVE_SHARE_STOPPED_BODY = { status: "stopped" } as const;

export function createLiveShareTombstone(id: string, serverNow: number): LiveShareTombstone {
  return { id, kind: "stopped", stoppedAt: serverNow };
}

export function isStoredLiveShareTombstone(value: unknown): value is LiveShareTombstone {
  if (typeof value !== "object" || value === null) return false;
  const tombstone = value as Partial<LiveShareTombstone>;
  return typeof tombstone.id === "string" && tombstone.kind === "stopped" && typeof tombstone.stoppedAt === "number";
}

export function isStoredLiveShareEntry(value: unknown): value is StoredLiveShareEntry {
  return isStoredLiveShareRecord(value) || isStoredLiveShareTombstone(value);
}

export function isLiveShareEntryExpired(entry: StoredLiveShareEntry, serverNow: number): boolean {
  return entry.kind === "stopped"
    ? serverNow - entry.stoppedAt > LIVE_SHARE_RETENTION_MS
    : isLiveShareRecordExpired(entry, serverNow);
}

export function isLiveShareRecordExpired(record: LiveShareRecord, serverNow: number): boolean {
  return record.kind === "stopwatch"
    ? isLiveStopwatchRecordExpired(record, serverNow)
    : isLiveCountdownRecordExpired(record, serverNow);
}

export function toLiveShareSnapshot(record: LiveShareRecord, serverNow: number): LiveShareSnapshot {
  return record.kind === "stopwatch" ? toLiveStopwatchSnapshot(record, serverNow) : toLiveCountdownSnapshot(record, serverNow);
}

/** Viewer-side: validates whichever snapshot kind the server sent. */
export function parseLiveShareSnapshot(input: unknown): ParseResult<LiveShareSnapshot> {
  if (typeof input === "object" && input !== null && (input as { timerType?: unknown }).timerType === "stopwatch") {
    return parseLiveStopwatchSnapshot(input);
  }
  return parseLiveCountdownSnapshot(input);
}
