/**
 * Timer control lock — pure rules, no React. The lock exists only while a
 * timer is running: it can only be engaged then, and it is released the
 * moment the timer stops running for any reason (a countdown or Pomodoro
 * phase finishing, a session completing). It is never persisted, so a
 * reload always starts unlocked.
 *
 * Pomodoro with auto-start on moves straight from one running phase to the
 * next, so the lock stays on across those phases; with auto-start off, the
 * phase ends in "awaiting-start" and the lock is released so Start works.
 */

/** Whether the controls are effectively locked right now. */
export function isControlLockActive(requested: boolean, isRunning: boolean): boolean {
  return requested && isRunning;
}

/** True when a requested lock must be dropped because the timer stopped running. */
export function shouldReleaseControlLock(requested: boolean, isRunning: boolean): boolean {
  return requested && !isRunning;
}
