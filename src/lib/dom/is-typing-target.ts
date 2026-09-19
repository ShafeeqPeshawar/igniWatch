/**
 * Shared by every tool's keyboard-shortcut hook (stopwatch, countdown,
 * pomodoro): true when a keydown's target is a form control or editable
 * region, so global shortcuts (Space, R, S, ...) can defer to normal typing
 * instead of hijacking it. Extracted here once a third consumer needed it —
 * see docs/ARCHITECTURE.md's dependency/structure policy on when to extract
 * vs. duplicate.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}
