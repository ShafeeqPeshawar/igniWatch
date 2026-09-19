# Features by Phase

Status legend: **Planned** (not started) · **In Progress** · **Done**

This file tracks feature-level scope and status as phases land. Update the status column as work progresses; do not mark something Done until it has been verified per the CLAUDE.md engineering rules. See [ROADMAP.md](ROADMAP.md) for phase sequencing and [PRODUCT.md](PRODUCT.md) for the full long-term feature set this table is drawn from.

## Phase 1 — Foundation & Design System

| Feature | Status |
|---|---|
| Next.js + TypeScript project initialized | Done |
| Design tokens (typography, colour, spacing) | Done |
| Light/dark theme system | Done |
| Base surfaces, buttons, and control styles | Done |
| Icon strategy established | Done |
| Motion principles + reduced-motion behaviour | Done |
| Accessibility baseline (focus states, contrast, semantic layout) | Done — not yet independently verified with automated tooling, see [ACCESSIBILITY.md](ACCESSIBILITY.md) |
| SEO scaffolding (Metadata API, sitemap.ts, robots.ts) | Done |
| Lint/typecheck tooling | Done |
| Automated test tooling | Deferred — see [ARCHITECTURE.md](ARCHITECTURE.md) dependency policy |

## Phase 2 — Stopwatch (complete)

| Feature | Status |
|---|---|
| `/stopwatch` route with SEO content | Done |
| Digital stopwatch display (hero, with chronograph sweep ring) | Done |
| Start / pause / resume / reset | Done — Reset intentionally disabled while running |
| Lap recording and lap history | Done — newest-first, scrollable, capped height |
| Wall-clock-accurate timing engine (`lib/timing`) | Done — unit tested, see `stopwatch.test.ts` |
| Keyboard shortcuts (Space/L/R) | Done |
| Focus view (Fullscreen API + in-page fallback) | Done — keyboard focus trap and restoration for the fallback path fixed in the refinement pass, see [ACCESSIBILITY.md](ACCESSIBILITY.md) |
| Ring/digit composition refined (no mobile overlap) | Done — see [UI-UX.md](UI-UX.md) |
| Supporting content reduced to essentials | Done — see [SEO.md](SEO.md) |
| Analog stopwatch face | Not built — deferred to Phase 6 per [ROADMAP.md](ROADMAP.md) |

## Phase 3 — Countdown Timer (complete)

| Feature | Status |
|---|---|
| `/countdown-timer` route with SEO content | Done |
| Duration presets (1/5/10/15/30/45 min, 1 hour) | Done — configure-only, never auto-starts |
| Custom duration entry (H/M/S) | Done — large tabular-numeral fields, not a plain form |
| Start / pause / resume / reset / restart | Done — Reset and Restart both disabled while running; see [ARCHITECTURE.md](ARCHITECTURE.md) for the distinction |
| Timestamp/deadline-accurate countdown engine (`lib/timing/countdown.ts`) | Done — unit tested, see `countdown.test.ts` |
| Progress ring (linear drain over the full duration) | Done — deliberately different visual language from the stopwatch's sweep, see [UI-UX.md](UI-UX.md) |
| Completion state + selectable completion sound | Done — 5 generated Web Audio sounds (Alarm/Bell/Chime/Digital/Gentle) plus Sound off, no audio assets; popover selector with preview, persisted, old on/off preference migrated |
| Repeating completion alarm (Ring duration: Once/10 sec/30 sec/Until stopped) | Done — explicit start/stop alarm session (`lib/audio/alarm-session.ts`), pure/tested scheduling logic, "Stop sound" action, persisted separately from the sound choice, default 30 sec |
| Keyboard shortcuts (Space/R) | Done |
| Focus view (Fullscreen API + in-page fallback, keyboard trap) | Done — reused `useFocusView` from Phase 2 unchanged, no generalization needed |
| Navigation updated ("Timers" → `/countdown-timer`) | Done |
| Screen Wake Lock | Not built — outside the Phase 3 brief actually given; candidate for a future pass, see [PERFORMANCE.md](PERFORMANCE.md) browser-limitations notes |

## Phase 4 — Pomodoro Timer (complete)

| Feature | Status |
|---|---|
| `/pomodoro-timer` route with SEO content | Done |
| Pure Pomodoro domain/timing engine (`lib/timing/pomodoro.ts`) | Done — unit tested, see `pomodoro.test.ts` (30 tests: exact Classic/Deep Work/Custom sequences, skip semantics, background multi-phase resolution) |
| Classic preset (25 focus / 5 short break / 15 long break, 4 focus sessions) | Done |
| Deep Work preset (50 focus / 10 short break / 20 long break, 3 focus sessions) | Done |
| Custom plan (focus/short-break/long-break minutes, session count) | Done — four independent minute-based fields, clamped |
| Bounded session model — short break after every non-final focus period, long break after the final focus period, session completes when that long break completes | Done — a structural rule, not a "long break every N sessions" setting |
| Manual phase transitions (awaiting-start state, next phase loaded at full duration) | Done — Auto-start OFF by default |
| Optional Auto-start (chains phases from exact prior deadlines; correctly resolves multiple elapsed phases after a backgrounded tab) | Done |
| Skip (from running/paused/awaiting-start) without corrupting session progress | Done — skipped focus time is never credited in the completed-work summary |
| Phase-transition and session-completion audio | Done — reuses Phase 3's sound system; transition sound plays once, final completion respects the stored Ring duration, "Stop sound" available |
| Preferences persisted (Auto-start, selected plan) | Done — active session state is deliberately not persisted |
| Keyboard shortcuts (Space, S) | Done |
| Focus view (Fullscreen API + in-page fallback) | Done — reuses `useFocusView` from Phase 2 unchanged |
| Navigation updated ("Pomodoro" → `/pomodoro-timer`) | Done |
| UI/UX refinement pass (phase/session hierarchy, dot sizing, awaiting-start clarity, preset duration subtext) | Done |
| Browser notifications | Not built — deferred, see [ROADMAP.md](ROADMAP.md) Phase 7 |
| Persistent statistics/history | Not built — outside the Phase 4 brief actually given |

## Phase 5 — World Clock / Time Zone Converter

| Feature | Status |
|---|---|
| `/world-clock` and `/time-zone-converter` routes | Planned |
| City/time zone search (Intl-based) | Planned |
| Saved favourite locations | Planned |
| Multi-location display and comparison | Planned |

## Phase 6 — Design system expansion

| Feature | Status |
|---|---|
| Analog stopwatch/clock faces | Planned |
| Additional themes / accent colours | Planned |
| Movable, resizable, lockable widgets | Planned |

## Phase 7 — Reminders & Alarms

| Feature | Status |
|---|---|
| Reminders and alarms | Planned |
| Notification permission flow with fallback | Planned |

## Phase 8 — Ambient sounds

| Feature | Status |
|---|---|
| Ambient sound options (rain, wind, breeze, etc.) | Planned |
| Volume control and mute | Planned |

## Phase 9 — PWA / offline

| Feature | Status |
|---|---|
| Installable PWA | Planned |
| Offline support (Chrome/Edge/Android-first, iOS degraded) | Planned |

## Phase 10+ — Differentiators

| Feature | Status |
|---|---|
| Shareable / synchronized timers, QR access | Planned |
| Embeddable clocks/timers | Planned |
| Session statistics | Planned |
| Accounts / cloud sync | Planned |

See [MONETIZATION.md](MONETIZATION.md) for commercial features layered on top of this scope.
