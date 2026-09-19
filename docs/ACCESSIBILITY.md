# Accessibility

Accessibility is part of the architecture and design from the beginning (Phase 1), not added at the end. Target standard: WCAG 2.1 AA as a baseline, applied to every tool page and control as it's built.

## Requirements

- **Semantic HTML** — native elements (`button`, `nav`, `main`, headings in logical order) used before reaching for ARIA; ARIA only where semantic HTML genuinely cannot express the interaction.
- **Keyboard operation** — every interactive control (start/pause/reset, presets, navigation, dialogs) is fully operable by keyboard alone. A per-feature keyboard map is documented in [FEATURES.md](FEATURES.md) or inline in the relevant feature's docs as shortcuts are added (e.g. Space to start/pause, R to reset).
- **Focus management** — visible focus states on every interactive element (see [UI-UX.md](UI-UX.md) design tokens); focus is trapped appropriately in dialogs/overlays and returned to a sensible element on close.
- **Screen reader support** — dynamic content (e.g. a ticking timer) uses appropriate live-region behaviour without being disruptively verbose; controls have accessible names, not icon-only buttons with no label.
- **Colour contrast** — all text and meaningful UI against its background meets WCAG AA contrast in both light and dark themes; this is a hard constraint on the colour token system, not a post-hoc check.
- **Reduced motion** — every animation respects `prefers-reduced-motion`, per [UI-UX.md](UI-UX.md); no functionality depends on motion being present.
- **Accessible dialogs/overlays** — any modal, popover, or overlay follows correct focus-trap and `aria-*` conventions for its role.
- **Touch targets** — interactive elements meet minimum touch target size guidelines on mobile.

## Phase 1 status

The shell was built against this baseline rather than retrofitted: a single global `:focus-visible` rule (`globals.css`) rather than per-component focus styling; the theme toggle and mobile menu trigger are real `<button>` elements with `aria-label`/`aria-expanded`/`aria-pressed` as appropriate; not-yet-live nav items use `aria-disabled="true"` on non-interactive `<span>` elements (not disabled-looking links, which would be misleading to both sighted and screen-reader users); the decorative watch-face preview is `aria-hidden="true"` since it conveys no real information; heading order is `h1` (hero) → `h2` (feature preview) with no skipped levels; the global `prefers-reduced-motion` rule covers every future transition, not just Phase 1's. This has not yet been checked with an automated tool (axe/Lighthouse) or a screen reader — see Verification below.

## Phase 2 status: the Stopwatch

New interaction patterns established building `/stopwatch` (`src/components/stopwatch/`), intended as the template for future tools:

- **Live regions that don't chatter.** The rapidly-changing time display itself carries no `aria-live` — it's a plain, on-demand-readable element (with `aria-label` giving a natural-language rounded reading, e.g. "2 minutes 15 seconds", separate from the visually precise hundredths-of-a-second digits). A single `role="status" aria-live="polite"` region elsewhere on the page is updated only on discrete events (start/pause/resume/reset/a lap being recorded) via `useStopwatchAnnouncement`, never on every tick. Do not attach `aria-live` to a value that updates faster than about once a second.
- **Disabled means genuinely disabled, always present.** Lap and Reset are real `disabled` buttons (not merely styled to look inactive) when their action isn't currently valid — Reset specifically only while paused — rather than being removed from the DOM, so their state is predictable and announced correctly by assistive tech, and their position never shifts.
- **Icon+text buttons, not icon-only.** Every stopwatch control button has visible text alongside its icon (e.g. "Start", "Lap", "Reset") — the accessible name and the visible label are the same text, satisfying WCAG 2.5.3 (Label in Name) by construction rather than needing a separate `aria-label` to keep in sync.
- **Keyboard shortcuts don't hijack typing.** Space/L/R are ignored whenever the event target is a form control or `contentEditable`, or a modifier key is held — see `useStopwatchShortcuts`.
- **Decorative graphics stay decorative.** The chronograph sweep ring behind the time display is `aria-hidden="true"`; nothing essential is conveyed only through it since the exact time is already in the (readable) digits.
- **Reduced motion applies to functional, not just cosmetic, motion.** The sweep ring's position is recalculated every tick same as the digits — under `prefers-reduced-motion` it still updates (removing it would make the ring lag behind or misrepresent the real elapsed time, which is worse than leaving it be), because it's driven by real data, not a decorative CSS animation loop.
- **Focus view keyboard containment (fixed in the Phase 2 refinement pass).** `useFocusView` now manages keyboard focus fully:
  - On entering focus view, focus moves to the first focusable element inside it (the exit/minimize button, in practice).
  - **Fallback overlay** (used where the Fullscreen API is unavailable — notably iOS Safari): Tab is manually trapped within the overlay's focusable elements. The wrap-around decision (does this Tab/Shift+Tab press need to jump to the other end of the trap, or is default browser behavior already correct?) is a small pure function, `getFocusWrapTarget` (exported from `use-focus-view.ts`), unit tested in `use-focus-view.test.ts` independent of the DOM.
  - **Real Fullscreen API path**: no manual trap is added — the browser's own fullscreen implementation already confines interaction to the fullscreen element's subtree, so a second trap would be redundant. This is the "prefer native platform behavior where available" choice.
  - Escape exits focus view in both paths (already existed; unchanged).
  - On exit (either path, either trigger), focus is restored to whatever element had focus immediately before entering — in practice, the button that launched focus view.
  - No dependency was added — the whole fix is a `querySelectorAll` scoped to the focus-view container, a `Tab` keydown listener, and the pure wrap-decision function above.

## Phase 3 status: the Countdown Timer

`/countdown-timer` (`src/components/countdown/`) reuses every applicable Phase 2 pattern above unchanged (live-region discipline, disabled-not-hidden secondary controls, icon+text buttons, decorative-graphics-stay-decorative, functional-motion-isn't-disabled, and the full focus-view keyboard containment fix — `useFocusView` is imported as-is, no changes were needed). What's new:

- **Visible labels on the duration inputs.** Each of the three custom-duration fields (`DurationEditor`) has a real `<label htmlFor>` ("Hours", "Minutes", "Seconds"), not just an `aria-label` — visible labels were an explicit requirement here, not an accessible-name-only shortcut.
- **Presets are a labeled group of toggle-like buttons.** `DurationPresets` wraps its pills in `role="group" aria-label="Preset durations"`, and the currently-selected preset (when the configured duration matches one exactly) is marked `aria-pressed="true"` — so screen reader users get the same "this one is currently selected" information sighted users get from the accent-colored pill.
- **No information conveyed only through colour.** The near-completion "urgency" cue (see [UI-UX.md](UI-UX.md)) is a motion change (a gentle pulse) on a ring whose *fill level* already communicates progress — not a colour change standing alone as the only signal of anything.
- **Completion is a real state change, not just a sound.** The visible "Time's up" text and the `role="status"` announcement ("Timer complete") both fire independent of whether the completion sound is enabled — a user with sound off, or a screen-reader user, still gets a clear, non-repeating signal that the timer finished.
- **The sound selector is a labeled popover, not a bare toggle (updated in the completion-sound enhancement pass).** The trigger button has `aria-haspopup="true"` and `aria-expanded`, and its icon (`Volume2`/`VolumeX`) reflects whether the current selection is "off" — same discreet, always-visible trigger the original on/off toggle used, not a new permanently-visible panel. Inside the popover, each of the six options (five named sounds plus "Sound off") is a real `<button>` with `aria-pressed` reflecting selection, **plus a visible checkmark icon** — selection is never conveyed by colour/weight alone. Each sound (except "Sound off") has a separate preview `<button aria-label="Preview {name}">`, so selecting and previewing are distinct, individually-labeled actions rather than one ambiguous control. The popover closes on Escape or on a click outside it; nothing traps Tab inside it (unlike focus view) since it's a lightweight disclosure, not a modal — every row remains reachable via plain Tab order either way.
- **Sound is still never the only indication of completion.** Unchanged from before: the "Time's up" text and the `role="status"` announcement both fire independent of which sound (if any) is selected.
- **Ring duration is a labeled, keyboard-accessible group of options (repeating-alarm addition).** `RING_DURATIONS` renders the same way the sound list does: real `<button>`s with `aria-pressed` plus a visual (border/background) selected state, grouped under `role="group" aria-label="Ring duration"`, inside the same popover as the sound list — reusing the established pattern rather than inventing a new one for a second setting.
- **Alarm repetitions are never announced individually.** Only the one-time "Timer complete" live-region announcement fires when the countdown finishes; each subsequent repetition of the alarm sound is pure audio with no corresponding DOM/live-region update, so a screen reader never reads anything out again for the second, third, etc. repetition.
- **"Stop sound" is a real, reachable, unambiguous control.** It's a plain `<button>` (own accessible name, no icon-only affordance to guess at), positioned distinctly from — not inside — the Restart/"Set new timer" button group, so it can't be confused with either. It's only rendered while it could plausibly do something (a non-"Once", non-"Sound off" alarm has just started) rather than permanently, avoiding a dead control sitting in the completed state's UI. Escape also stops it, but only when focus view isn't active (see `CountdownApp`) — Escape already means "exit focus view" there, and overloading the same key for two purposes at once would be unpredictable, so this deliberately doesn't apply in that context; "Stop sound" itself remains available regardless.

## Verification

Automated tooling (axe, Lighthouse) and manual keyboard/screen-reader passes are not yet run as part of an automated check — there's no CI yet to run them in. Until then, treat each phase's accessibility claims as implemented-per-the-standard-above but not independently verified, and spot-check manually (Tab through the page, toggle the theme, resize to mobile width) before relying on them.

## Working principle

A feature is not "done" until it has been checked against this list, not only against its functional requirements. Accessibility gaps found later are treated as defects, not backlog items.
