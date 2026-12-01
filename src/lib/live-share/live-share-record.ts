/**
 * The union of every live-share record kind the store holds — countdown
 * (Countdown Timer and Pomodoro long break) and stopwatch — plus the few
 * kind-dispatching helpers the store, routes and viewer share. Pure.
 */
import {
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
