# Roadmap

Development proceeds in phases. Do not implement a later phase's scope while working on an earlier one, and do not begin a phase without explicit approval. See [FEATURES.md](FEATURES.md) for the feature-level checklist backing each phase.

## Phase 0 — Assessment (complete)

Workspace inspection, technology evaluation, and this documentation set.

## Phase 1 — Foundation & Design System (complete)

Next.js + TypeScript project initialization; folder architecture; **the foundational visual identity and design token system** (typography, colour system, spacing, surfaces, buttons/controls, icon strategy, light/dark themes, motion principles and reduced-motion behaviour, accessibility baseline); a non-functional shell (header/nav/theme toggle, hero with a decorative watch-face preview, feature-category preview, footer) to validate the visual direction; SEO scaffolding (Metadata API, `sitemap.ts`, `robots.ts`); lint/typecheck tooling. No stopwatch/timer feature logic — UI/UX was established before any feature widget was built, not deferred to a later phase. Automated test tooling was deliberately deferred (no domain logic exists yet to test); it arrives with Phase 2's timing engine. Full detail: [FEATURES.md](FEATURES.md).

## Phase 2 — Stopwatch (complete)

`/stopwatch`: digital stopwatch, start/pause/resume/reset, lap recording and history, wall-clock-accurate timing engine (unit tested), keyboard shortcuts, focus/fullscreen view, responsive and accessible, real SEO content. Set the reusable "hero timepiece" visual pattern (see [UI-UX.md](UI-UX.md)) and the `useSyncExternalStore`-based ticking pattern (see [ARCHITECTURE.md](ARCHITECTURE.md)) that future timers/clocks build on. Analog face and multiple watch faces remain deferred to Phase 6. Full detail: [FEATURES.md](FEATURES.md).

## Phase 3 — Countdown Timer (complete)

`/countdown-timer`: duration presets plus a precise custom-duration editor, start/pause/resume/reset/restart, a timestamp/deadline-accurate countdown engine (unit tested), a linear-drain progress ring, focus/fullscreen view (reusing Phase 2's `useFocusView` unchanged), keyboard shortcuts, and real SEO content. Navigation updated ("Timers" now links to it). Established that the Phase 2 patterns (ring geometry technique, control capsule layout, focus-view hook, discrete-announcement pattern) generalize cleanly to a second tool without modification — see [ARCHITECTURE.md](ARCHITECTURE.md) and [UI-UX.md](UI-UX.md) for exactly what was reused vs. built fresh.

Completion behaviour went through a full pass of its own: six generated Web Audio completion sounds (Alarm — default — Bell, Chime, Digital, Gentle, and Sound off) selectable and previewable from a popover, plus a repeating alarm with a selectable Ring duration (Once, 10 sec, 30 sec, Until stopped — default 30 sec) built on an explicit start/stop/cleanup alarm session (`lib/audio/alarm-session.ts`) so repetition can never stack or leak timers, and a "Stop sound" action. Both the sound choice and the ring duration persist locally, independent of each other. See [FEATURES.md](FEATURES.md) and [ARCHITECTURE.md](ARCHITECTURE.md) for the full detail.

Screen Wake Lock was not implemented (outside the brief actually given for this phase); a candidate for a future pass.

## Phase 4 — Focus / Pomodoro Timer

Builds on the countdown engine: focus mode (dim/blur of surrounding UI), full-screen mode with iOS fallback.

## Phase 5 — World Clock / Time Zone Converter

`/world-clock`, `/time-zone-converter`: Intl-based city/time zone search, saved favourites, multi-location display and comparison.

## Phase 6 — Design system expansion

Analog stopwatch/clock faces, additional themes and accent colours, movable/resizable/lockable widgets. Builds on the Phase 1 token system.

## Phase 7 — Reminders & Alarms

Notification-permission flow with fallback where browser restrictions apply.

## Phase 8 — Ambient sounds

Optional ambient sounds for focus/break sessions, with volume control and mute.

## Phase 9 — PWA / offline

Installable PWA and offline support; iOS treated as a degraded-but-functional target given its more limited PWA support.

## Phase 10+ — Differentiators & monetization infrastructure

Shareable/synchronized timers, QR-code access, embeds, session statistics, accounts/cloud sync, and the commercial features described in [MONETIZATION.md](MONETIZATION.md). Each of these requires revisiting [SECURITY.md](SECURITY.md) and [ARCHITECTURE.md](ARCHITECTURE.md) when it starts, since they introduce a backend for the first time.

## MVP scope

Phases 1–5 constitute a realistic MVP: it covers the highest-value SEO targets (stopwatch, countdown timer, focus/Pomodoro, world clock) with the premium UI/UX established in Phase 1, rather than spreading thin across every feature in [PRODUCT.md](PRODUCT.md) at once.
