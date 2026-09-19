/**
 * Pure scheduling decisions for the repeating completion alarm — no
 * setTimeout, no AudioContext, no React. This is what's actually testable
 * without real wall-clock waiting; src/lib/audio/alarm-session.ts is the
 * thin imperative layer that drives real timers from these decisions.
 * Deliberately separate from src/lib/timing/countdown.ts: the countdown
 * engine has no idea this exists, and never will.
 */

export type RingDurationId = "once" | "10s" | "30s" | "until-stopped";

export const DEFAULT_RING_DURATION: RingDurationId = "30s";

export const RING_DURATIONS: ReadonlyArray<{ id: RingDurationId; label: string }> = [
  { id: "once", label: "Once" },
  { id: "10s", label: "10 sec" },
  { id: "30s", label: "30 sec" },
  { id: "until-stopped", label: "Until stopped" },
];

export type AlarmStatus = "idle" | "ringing" | "stopped";

export type AlarmState = {
  status: AlarmStatus;
  ringDuration: RingDurationId;
  playCount: number;
  startedAt: number | null;
};

export function createIdleAlarmState(): AlarmState {
  return { status: "idle", ringDuration: DEFAULT_RING_DURATION, playCount: 0, startedAt: null };
}

export function startAlarm(ringDuration: RingDurationId, now: number): AlarmState {
  return { status: "ringing", ringDuration, playCount: 0, startedAt: now };
}

export function stopAlarm(state: AlarmState): AlarmState {
  if (state.status !== "ringing") return state;
  return { ...state, status: "stopped" };
}

/** Records that a repetition just played. */
export function recordPlay(state: AlarmState): AlarmState {
  if (state.status !== "ringing") return state;
  return { ...state, playCount: state.playCount + 1 };
}

/**
 * Should another repetition be scheduled? Pure function of state + now —
 * does not itself schedule anything. "10s"/"30s" allow the repetition
 * already in flight when the limit is crossed to finish (so the actual
 * ringing time is "approximately" the stated duration, within one repeat
 * interval, per the product requirement's own wording), rather than
 * cutting a sound off mid-playback.
 */
export function shouldPlayAgain(state: AlarmState, now: number): boolean {
  if (state.status !== "ringing") return false;
  if (state.ringDuration === "once") return state.playCount < 1;
  if (state.ringDuration === "until-stopped") return true;
  if (state.startedAt === null) return false;
  const limitMs = state.ringDuration === "10s" ? 10_000 : 30_000;
  return now - state.startedAt < limitMs;
}

const VALID_RING_DURATIONS = new Set<string>(RING_DURATIONS.map((duration) => duration.id));

export function resolveStoredRingDuration(raw: string | null): RingDurationId {
  if (raw !== null && VALID_RING_DURATIONS.has(raw)) return raw as RingDurationId;
  return DEFAULT_RING_DURATION;
}
