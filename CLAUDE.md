# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

igniWatch is a commercial-quality web platform for stopwatches, timers, clocks, and focus tools. It has two first-class, non-negotiable requirements: strong organic SEO (individual tools live at crawlable, indexable URLs such as `/stopwatch` and `/world-clock`) and a premium, distinctive, highly usable UI/UX from the first phase onward.

Full product vision: [docs/PRODUCT.md](docs/PRODUCT.md)

## Status

Phase 1 ("Foundation & Design System"), Phase 2 ("Stopwatch"), Phase 3 ("Countdown Timer"), Phase 4 ("Pomodoro Timer"), and Phase 5 ("World Clock" and "Time Zone Converter") are complete: `/world-clock` and `/time-zone-converter` have both passed human visual/interaction review and are checkpointed. **Phase 6E ("Design system expansion — analog faces and accent colours") is now COMPLETE.** Three analog faces — Precision, Minimal, Classic — are implemented and human-visually-approved/frozen on both `/stopwatch` and `/world-clock` (desktop, mobile, light, dark). Four curated analog accent colours — Ember, Precision Blue, Emerald, Graphite — are implemented on a scoped, analog-instrument-only CSS axis (`--analog-accent`, via a `data-analog-accent` attribute — never the site-wide `--accent`), independently persisted per tool and per preference (face vs. accent), and human-real-browser-visually-approved on both Stopwatch and World Clock. All of this is human-verified hydration-safe (`useSyncExternalStore`-based stores, deterministic server snapshots, explicit-write-only persistence — the same pattern proven since Phase 6D3.1). See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full phase-by-phase history. **Phase 6F ("Focus Workspace") is now COMPLETE — 6F1 through 6F5 are all implemented and human-approved, for both Digital and Analog, pointer- and keyboard-operable.** Scope remains Stopwatch-only per the original approved plan. 6F1 (planning) and 6F2 (the pure geometry domain module + hydration-safe persistence foundation) laid the groundwork; **Phase 6F3 — the Digital Focus Workspace — is fully implemented and human-approved** after seven review-driven refinement rounds (6F3.1-6F3.7; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the full final architecture and its evolution). Final shape: `DIGITAL_WIDGET_CONSTRAINTS` bounds free resize to 360×180 through 1000×480 (560×280 default); elapsed-time digits continuously resize 48-176px (both width and height constrain the result, no discrete jumps); the Stopwatch action capsule stays one fixed size throughout (a deliberate product decision — resizing a stopwatch is about reading the time, not resizing buttons); the four manipulation controls (Move/Lock/Reset Layout/Resize) are fixed 36×36 buttons; live drag/resize delivery is entirely React-state-free — gesture-scoped, single-pending `requestAnimationFrame` coalescing applies position/size via direct CSS-custom-property DOM writes, with persistence committing exactly once per gesture on `pointerup`/`pointercancel`; mobile keeps free move/resize disabled and the pre-existing centered Focus view unchanged; the entry/exit control reads "Focus workspace"/"Exit focus workspace" (real Fullscreen API where available, in-page fallback where not). **Human approval record (Digital):** performance, visual composition at minimum/default/maximum size, manipulation-control positioning, Focus-entry discoverability, lock behaviour, persistence, and mobile/narrow-viewport behaviour have all been manually verified in a real browser.

**Phase 6F4 (Analog Focus Workspace) extends the identical infrastructure to Analog and is fully implemented and human-approved** — a second, independent `WorkspaceWidget` instance, `useFocusView`/gesture/RAF/CSS-custom-property architecture completely unmodified. `ANALOG_WIDGET_CONSTRAINTS.lockAspectRatio` (set since 6F2, only now exercised) keeps the widget a true square; `computeGeometryAfterResize` gained one small, purely additive delta-averaging branch (only ever active when `lockAspectRatio` is set, so Digital's own resize math is provably unaffected) so a mostly-vertical drag on the resize handle still resizes a square widget meaningfully. `ANALOG_WIDGET_CONSTRAINTS`/`DEFAULT_ANALOG_WIDGET_GEOMETRY` were derived from the existing approved non-workspace Analog sizes and are all human-approved: min 280×280 (revised up once, during human review — Phase 6F4.1 — after an initial 220×220 candidate made the dial read as visually subordinate to the fixed action capsule), default 440×440, max 600×600. Only the dial continuously resizes (one CSS custom property, `--analog-dial-size`, sized onto the dial's existing container — no face-geometry recalculation, since the SVGs already scale via `viewBox`/`h-full w-full`); the eyebrow, companion readout, and Stopwatch controls keep their exact existing fixed sizing, applying Digital's own 6F3.5 "only the hero element should scale" lesson from the start. All three faces (Precision/Minimal/Classic) and all four accents work unmodified. Independent persistence reuses the already-existing `igniwatch-stopwatch-workspace-analog` store. **Human approval record (Analog):** visual composition at default (dial as hero element), performance (resize/sweep-hand/Move smoothness while running), aspect ratio (perfectly circular throughout resizing), minimum, maximum, lock, Reset Layout, persistence, Digital/Analog independence, all three faces, all four accents, and mobile behaviour have all been manually verified in a real browser.

**Phase 6F5 (Focus Workspace keyboard control & accessibility) adds keyboard Move/Resize to the existing Move/Resize handles and is fully implemented and human-approved** — no change to approved geometry, visuals, timing, pointer performance, persistence architecture, faces, accents, or mobile behaviour. Arrow keys nudge/resize by 10px (`WORKSPACE_KEYBOARD_STEP_PX`), 50px with Shift (`WORKSPACE_KEYBOARD_STEP_PX_LARGE`); Digital keeps independent width/height axes, Analog resolves any direction to a single square scalar step by reusing the Phase 6F4 lockAspectRatio delta-averaging (no second, Analog-specific resize path). `computeGeometryAfterKeyboardMove`/`computeGeometryAfterKeyboardResize` (`lib/workspace/workspace-interaction.ts`) are thin wrappers around the existing `computeGeometryAfterDrag`/`computeGeometryAfterResize` — zero duplicated clamping. Each key press is one discrete commit through the same `onWorkspaceChange` pointer gestures already use on `pointerup` — no RAF, no live-gesture machinery, no keyboard-only state. Locked workspaces have no keyboard bypass, since Move/Resize handles (where the new `onKeyDown` lives) are only ever rendered while unlocked. Accessible names renamed to "Move workspace"/"Resize workspace"/"Lock workspace"/"Unlock workspace"/"Reset workspace layout" with matching `title` tooltips, and the Move/Resize handles gained a screen-reader-only `aria-describedby` instruction — no visible help panel added. Escape and the existing Space/L/R Stopwatch shortcuts are unaffected. **Human approval record:** Digital and Analog keyboard Move/Resize (all directions, normal and larger Shift steps, viewport/min/max containment, Analog stays perfectly square), Lock/Unlock (no keyboard bypass), keyboard-set persistence (exit/re-entry and full browser refresh), and the accessible control terminology have all been manually verified in a real browser. **Phase 6F ("Focus Workspace") is now COMPLETE** — 6F1 through 6F5 are all implemented and human-approved; no further Phase 6F work remains planned. Countdown, Pomodoro, and World Clock remain untouched and out of scope. See [docs/ROADMAP.md](docs/ROADMAP.md).

Phases 7 ("Reminders & Alarms") and 8 ("Ambient Sounds") are also COMPLETE and HUMAN APPROVED in full. **Phase 9 ("PWA / Offline Support") is now COMPLETE AND HUMAN APPROVED in full:** 9A through 9F (manifest/icons, Service Worker, offline caching, Ambient audio offline handling, update lifecycle/offline UX) are COMPLETE and HUMAN APPROVED. **Phase 9G (accessibility/security/performance validation) is functionally COMPLETE and HUMAN APPROVED** — Tier 1 security headers and Content Security Policy, custom `not-found.tsx`/`global-error.tsx` pages the CSP's `style-src 'self'` required, a development-mode CSP compatibility fix, and two incidental bug fixes found during this phase's own human-testing rounds (Countdown Timer control layout stability; a Time Zone Converter SSR/hydration mismatch) — all human-verified in a real browser. **Phase 9H (final human review/checkpoint) is COMPLETE AND HUMAN APPROVED:** the Time Zone Converter fix's manual browser verification passed (normal session and fresh Incognito, no hydration error, a changed FROM location surviving a hard refresh); the fresh from-the-code re-audit found no blocking defect; and the project owner has given final human approval of Phase 9 as a whole, accepting its documented non-blocking limitations (Pomodoro decimal-input UX quirk; the standing accessibility-automation/screen-reader gap; full installable-PWA behavior remaining blocked on a real production HTTPS domain; `navigator.onLine`'s known under-reporting). **Phase 9 overall is COMPLETE AND HUMAN APPROVED.** Remaining production-specific verification (installability, HTTPS-dependent behavior, hosting-specific validation) belongs to Phase 10 (igniWatch v1.0 Launch Preparation), not Phase 9. See [docs/ROADMAP.md](docs/ROADMAP.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), "Phase 9G"/"Phase 9H," for the full phase-by-phase history and writeups.

## Tech stack

- Next.js 16 (App Router, Turbopack), React 19, TypeScript (strict)
- Tailwind CSS v4 — implementation tool only; the visual identity lives in the custom design tokens in `src/app/globals.css`, not Tailwind's defaults
- lucide-react for general-purpose UI icons
- npm (no workspaces/monorepo)
- Static generation per route by default; ISR reserved for future dynamic content
- Single-application architecture — see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for when a monorepo split would be justified
- Theme (light/dark) is hand-rolled (React context + a small no-flash inline script) — no `next-themes` dependency; see `src/components/theme`

## Commands

- `npm run dev` — start the dev server
- `npm run build` — production build
- `npm run start` — run a production build
- `npm run lint` — ESLint
- `npm run typecheck` — TypeScript, no emit
- `npm test` — Vitest, runs `src/**/*.test.ts` once (no watch mode)

Tests cover framework-independent domain logic only (`lib/timing`) — no component/e2e tests yet; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for what would justify adding them.

## Folder structure

```
src/
  app/            # routes, layout.tsx, globals.css (design tokens), robots.ts, sitemap.ts
  components/
    ui/           # foundational primitives: Button, Container, Card
    theme/        # theme provider, toggle, no-flash script
    layout/       # SiteHeader, SiteFooter, MobileNav
    home/         # Phase 1 shell-only sections: Hero, FeaturePreview, ClockPreview
    stopwatch/    # /stopwatch UI: display (Digital/Analog), display-mode toggle, controls, lap list, shortcuts hint, SEO content
    countdown/    # /countdown-timer UI: display, controls, presets, duration editor, SEO content
    pomodoro/     # /pomodoro-timer UI: display, controls, presets, plan editor, session progress, SEO content
    world-clock/  # /world-clock UI: app, local hero, location list/row, Add City search, hour-format toggle, SEO content
    converter/    # /time-zone-converter UI: app, source panel, time input, location search dialog, ambiguous/nonexistent notices, result list/row, SEO content
    audio/        # SoundMenu — shared popover between Countdown and Pomodoro
    analog/       # AnalogHand, PrecisionDial/PrecisionAnalogStopwatch/PrecisionAnalogClock, MinimalDial/MinimalAnalogStopwatch/MinimalAnalogClock, ClassicHand/ClassicDial/ClassicAnalogStopwatch/ClassicAnalogClock (all human-approved, frozen), AnalogFaceSelector (Precision/Minimal/Classic), AnalogAccentSelector (Ember/Precision Blue/Emerald/Graphite swatches) — all wired to both Stopwatch and World Clock, human-approved, frozen (Phase 6E complete)
    workspace/    # WorkspaceWidget — positions/resizes the Stopwatch inside Focus view only, one instance for Digital (Phase 6F3, COMPLETE and human-approved) and a second, independent instance for Analog (Phase 6F4, COMPLETE and human-approved) — both mounted conditionally in stopwatch-app.tsx, mutually exclusive by displayMode.mode, with zero changes to WorkspaceWidget itself needed for the second instance. Gesture data lives in a ref, not state; `pointermove` writes position + presentation directly to the DOM as CSS custom properties via gesture-scoped, single-pending `requestAnimationFrame` coalescing (zero React state/re-renders during a live gesture); `resolvePresentationVariables` prop keeps the widget itself agnostic to what "Digital"/"Analog" means. Plus its four fixed-36×36 drag/resize/lock/reset handle buttons (workspace-control-button-classes.ts for shared styling), reused unmodified by both instances. Move/Resize also respond to arrow keys (Phase 6F5, COMPLETE and human-approved): a discrete, RAF-free `onKeyDown` path that computes via `lib/workspace/workspace-interaction.ts`'s keyboard functions and commits once through the same `onWorkspaceChange` the pointer path uses; accessible names are "Move/Resize/Lock/Unlock workspace"/"Reset workspace layout" with matching `title` tooltips and a screen-reader-only instruction span per handle
  hooks/          # use-stopwatch, use-countdown, use-pomodoro, use-world-clock, use-time-zone-converter, use-{stopwatch,world-clock}-display-mode, use-{stopwatch,world-clock}-analog-{face,accent} (independent, hydration-safe, all wired), persisted-preference-store.ts (shared string-preference factory), persisted-json-preference-store.ts (sibling factory for structured/JSON values), use-stopwatch-workspace-geometry.ts (Digital/Analog workspace geometry+lock, each its own independently-persisted store; both now wired to /stopwatch's Focus Workspace — Digital since Phase 6F3, Analog since Phase 6F4), use-workspace-bounds.ts (ResizeObserver-based Focus-view-container measurement, shared by both the Digital and Analog Focus Workspaces, active while either is on screen), use-{stopwatch,countdown,pomodoro}-shortcuts, use-focus-view (shared), use-completion-sound
  lib/
    site-config.ts
    timing/       # framework-independent, unit-tested domain logic: stopwatch.ts, countdown.ts, pomodoro.ts, format.ts, clock-store.ts (shared), angle.ts, analog-stopwatch.ts, clock-hands.ts (Phase 6B hand-angle geometry, now driving /stopwatch's Analog mode)
    audio/        # Web Audio completion-sound synthesis (no assets, no dependency on lib/timing)
    dom/          # isTypingTarget — shared by all three shortcut hooks
    timezone/     # city directory, Intl-based formatting/DST utilities, saved-location domain model (backs /world-clock); wall-time.ts, converter-target.ts, converter-source.ts, default-wall-time.ts (backs /time-zone-converter); zoned-clock-parts.ts (backs the World Clock analog face)
    analog/       # analog-preferences.ts (Phase 6E2): AnalogFace/AnalogAccent domain types + pure resolvers — no rendering, no React
    workspace/    # workspace-geometry.ts: pure WidgetGeometry/WorkspaceBounds/WidgetConstraints domain model + clamping/resolver functions, including lockAspectRatio square-derivation (Digital's and Analog's constraints/defaults — Phase 6F3/6F4 — are both final, human-approved values). workspace-interaction.ts: pure drag/resize-delta-to-geometry math + resolveResetWorkspaceState, built on workspace-geometry.ts, including an aspect-lock-aware delta-averaging branch for square (Analog) resize, plus computeGeometryAfterKeyboardMove/computeGeometryAfterKeyboardResize (Phase 6F5, COMPLETE and human-approved): thin direction+step wrappers around the same computeGeometryAfterDrag/computeGeometryAfterResize, zero duplicated clamping. digital-workspace-presentation.ts: resolveDigitalWorkspacePresentation(widthPx, heightPx), the single authoritative piecewise-linear interpolation driving the Digital instrument's continuous digit-size/controls-gap presentation, plus resolveDigitalWorkspacePresentationVariables, a thin adapter reshaping it into a CSS-custom-property map for direct-DOM live delivery. analog-workspace-presentation.ts (Phase 6F4): resolveAnalogWorkspacePresentationVariables(widthPx, heightPx), the equivalent thin adapter for Analog's single `--analog-dial-size` CSS custom property — no interpolation needed, since the aspect-locked geometry's widthPx already is the dial's intended pixel size. No rendering, no React, no DOM in any of these files
    storage/      # minimal safe-localStorage wrapper, used by use-world-clock.ts (other tools keep their existing inline approach)
```

## Where things live

- Product vision & feature scope: [docs/PRODUCT.md](docs/PRODUCT.md)
- Architecture, folder structure, dependency policy: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Feature status by phase: [docs/FEATURES.md](docs/FEATURES.md)
- Design system & UI/UX standards: [docs/UI-UX.md](docs/UI-UX.md)
- SEO strategy: [docs/SEO.md](docs/SEO.md)
- Performance standards: [docs/PERFORMANCE.md](docs/PERFORMANCE.md)
- Accessibility standards: [docs/ACCESSIBILITY.md](docs/ACCESSIBILITY.md)
- Security & privacy posture: [docs/SECURITY.md](docs/SECURITY.md)
- Monetization direction (not implemented yet): [docs/MONETIZATION.md](docs/MONETIZATION.md)
- Phased roadmap: [docs/ROADMAP.md](docs/ROADMAP.md)

## Engineering rules

- Inspect existing code and read the relevant docs/ file before implementing anything.
- Do not modify unrelated functionality.
- Do not implement future phases unless explicitly requested.
- Only add a dependency when the current phase genuinely requires it — never "because it might be useful later."
- Prefer simple, maintainable solutions; avoid unnecessary abstraction and premature structure (e.g. no monorepo split, no global state library, until real complexity demonstrates the need).
- Keep domain/timing logic (`lib/timing`, `lib/timezone`, etc.) separate from presentation components.
- The Phase 1 shell/homepage is a technical foundation, not igniWatch's visual-quality bar — read [docs/UI-UX.md](docs/UI-UX.md) ("Timepieces are hero product elements" and "Commercial quality bar") before designing any tool screen (Stopwatch, Timer, Clock, ...).
- Never hide errors by disabling TypeScript, linting, or tests — investigate root causes.
- Run lint, typecheck, tests, and build after each implementation phase, once that tooling exists.
- Do not introduce a backend, database, authentication, payments, or advertising until a real requirement justifies it.
- Ask before destructive or hard-to-reverse operations, and before installing new dependencies.
- Do not claim something works without verifying it.

The block below is generated and re-added automatically by `next dev`/`next build` (see `node_modules/next/dist/server/lib/generate-agent-files.js`) — don't hand-edit it; removing it just recreates itself.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
