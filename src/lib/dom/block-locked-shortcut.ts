/**
 * Shared by the Stopwatch, Countdown and Pomodoro shortcut hooks while
 * "Lock controls" is on. Returns true when the hook must stop handling the
 * key. Space is swallowed (preventDefault) so it neither changes the timer
 * nor scrolls the page; every other shortcut letter simply does nothing.
 * Escape is never handled by these hooks, so leaving Focus still works,
 * and the lock button itself is shortcut-exempt, so Space/Enter on it
 * still unlock.
 */
export function blockLockedShortcut(event: Pick<KeyboardEvent, "code" | "preventDefault">, locked: boolean): boolean {
  if (!locked) return false;
  if (event.code === "Space") event.preventDefault();
  return true;
}
