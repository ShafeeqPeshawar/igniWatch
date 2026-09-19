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

## Phase 3 — Countdown Timer MVP

| Feature | Status |
|---|---|
| `/countdown-timer` route with SEO content | Planned |
| Custom durations and presets | Planned |
| Visual + audio completion alert | Planned |
| Screen Wake Lock with fallback | Planned |

## Phase 4 — Focus / Pomodoro Timer

| Feature | Status |
|---|---|
| Pomodoro/focus timer built on the countdown engine | Planned |
| Focus mode (dim/blur of surrounding UI) | Planned |
| Full-screen mode with iOS fallback | Planned |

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
