function pad(value: number, length = 2): string {
  return value.toString().padStart(length, "0");
}

/** "MM:SS.CC", switching to "H:MM:SS.CC" past 59 minutes. */
export function formatStopwatchTime(ms: number): string {
  const totalCentiseconds = Math.floor(ms / 10);
  const centiseconds = totalCentiseconds % 100;
  const totalSeconds = Math.floor(totalCentiseconds / 100);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const hours = Math.floor(totalMinutes / 60);

  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}.${pad(centiseconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}.${pad(centiseconds)}`;
}

/**
 * "MM:SS", or "H:MM:SS" when `showHours` is true. No hundredths — a
 * countdown's meaningful precision is whole seconds, unlike a stopwatch's.
 *
 * `showHours` is decided by the caller from the *configured total* duration,
 * not the current remaining value — a countdown that starts above an hour
 * will cross back under it during a normal run, and switching format
 * mid-countdown would reintroduce exactly the layout-shift problem the
 * stopwatch's format only risked rarely (see docs/UI-UX.md). Deciding once
 * up front keeps the digit count — and so the rendered width — constant for
 * the whole run.
 *
 * Remaining time is rounded up (ceil), not down: at 999ms remaining a
 * countdown should still read "0:01", not jump to "0:00" a full second
 * before it actually completes.
 */
export function formatCountdownTime(ms: number, showHours: boolean): string {
  const totalSeconds = Math.ceil(Math.max(0, ms) / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;

  if (showHours) {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(totalMinutes)}:${pad(seconds)}`;
}

/**
 * A natural-language duration ("1 minute 1 second") rounded to the nearest
 * second, for spoken/one-off screen-reader announcements — never for a
 * continuously updating live region, which would read out every tick.
 */
export function formatDurationForAnnouncement(ms: number): string {
  const totalSeconds = Math.round(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours} ${hours === 1 ? "hour" : "hours"}`);
  if (minutes > 0) parts.push(`${minutes} ${minutes === 1 ? "minute" : "minutes"}`);
  if (seconds > 0 || parts.length === 0) {
    parts.push(`${seconds} ${seconds === 1 ? "second" : "seconds"}`);
  }
  return parts.join(" ");
}
