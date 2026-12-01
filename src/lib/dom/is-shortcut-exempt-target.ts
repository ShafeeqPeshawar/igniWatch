/**
 * Marks a region whose own controls must keep their native keyboard
 * behaviour (Space/Enter activate a focused button) instead of a page's
 * global single-key shortcuts. Used by the live-share panel, so Space on
 * "Stop sharing" stops sharing rather than pausing the timer — while
 * Space anywhere else on the timer page keeps its Start/Pause meaning.
 */
export const SHORTCUT_EXEMPT_ATTRIBUTE = "data-keyboard-shortcuts";
export const SHORTCUT_EXEMPT_VALUE = "off";

/** True when a keydown's target is inside a region marked `data-keyboard-shortcuts="off"`. */
export function isShortcutExemptTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element)) return false;
  return target.closest(`[${SHORTCUT_EXEMPT_ATTRIBUTE}="${SHORTCUT_EXEMPT_VALUE}"]`) !== null;
}
