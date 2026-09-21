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

## Phase 4 — Pomodoro Timer (complete)

`/pomodoro-timer`: a bounded focus/break session with its own pure domain engine (`lib/timing/pomodoro.ts`, unit tested), not a reuse of `countdown.ts` directly — a Pomodoro session tracks a phase sequence and truthful completed-work accounting that a single countdown has no concept of. Three presets — Classic (25 focus / 5 short break / 15 long break, 4 focus sessions), Deep Work (50 / 10 / 20, 3 focus sessions), and Custom (four independently editable minute-based fields) — drive a structural rule rather than a configurable frequency: every non-final completed focus period is followed by a short break, the final focus period is followed by a long break, and completing that long break ends the session. Phase transitions are manual by default (an "awaiting-start" state loads the next phase at full duration and waits for explicit confirmation), with an optional Auto-start preference that chains phases from exact prior deadlines and correctly resolves multiple elapsed phases after a backgrounded tab. Skipping a phase advances the sequence without corrupting it, and skipped focus time is never credited as completed work in the session summary.

Reuses Phase 2/3's `useFocusView`, ring/digit geometry, and control-capsule pattern unchanged, and extends Phase 3's completion-sound system (`useCompletionSound`, `SoundMenu` relocated to `components/audio/` as a genuinely shared component) for phase-transition and session-completion audio. Navigation updated ("Pomodoro" → `/pomodoro-timer`); no `/focus-timer` thin-duplicate route was created. A dedicated UI/UX refinement pass followed initial implementation, separating phase/session hierarchy, enlarging the progress dots, and adding a restrained check indicator to the awaiting-start state.

## Phase 5 — World Clock (complete) / Time Zone Converter (complete)

`/world-clock`: a Local time hero (auto-detected from the browser's IANA zone, never geolocation, never persisted) plus an ordered list of saved international locations — city, country, current time, date, UTC offset, and a human-readable "ahead"/"behind" difference from Local, with a Yesterday/Tomorrow indicator where the calendar date genuinely differs. Built on the Phase 5 foundation (curated 203-city directory, `Intl`-based formatting/DST utilities, a low-frequency wall-clock source, a minimal local-storage abstraction — see [ARCHITECTURE.md](ARCHITECTURE.md)): first-time visitors are seeded with New York/Dubai/Tokyo (excluding any that share the visitor's own Local zone), can search and add any directory city through an accessible combobox dialog (no network request), and can reorder/remove saved locations through an explicit Edit mode. A 12-location maximum is enforced without silently evicting anything. 12-/24-hour format defaults to the browser locale and persists as an override. Navigation, sitemap, homepage, and reciprocal internal links were all updated to treat `/world-clock` as a real, live tool. The implementation went through a dedicated visual-refinement pass (corrected hero display sizing, human-readable time-difference wording, a refined Add City dialog and toolbar — see [UI-UX.md](UI-UX.md)) and has since passed human visual review in a real browser; this checkpoint is closed.

`/time-zone-converter`: converts an arbitrary source date/time (defaulting to Local, truthfully labeled — never a guessed city) to up to 5 target cities simultaneously, built entirely on the approved `lib/timezone/wall-time.ts` resolution engine (see [ARCHITECTURE.md](ARCHITECTURE.md) for the algorithm and its empirical justification). Ambiguous local times (a DST fall-back hour, read twice) present both verified occurrences with numeric UTC offsets and require an explicit choice — the UI never guesses on the user's behalf, mirroring the domain layer's own neutrality. Nonexistent local times (a spring-forward gap) show a plain-language explanation generated from the engine's actual transition data (never a hardcoded "+1 hour") with a one-tap correction to the next valid time. The date field is a native `<input type="date">` bounded to the supported 2000–2100 range; Today/Tomorrow/Now quick actions and the default first-load time (rounded up to the next 5 minutes) are all computed in the *source* zone's own calendar, not the browser's. Source and target selections persist; the arbitrary date/time being converted deliberately does not, and the 12/24-hour preference is shared with World Clock's existing stored setting rather than a second key. Navigation was deliberately **not** given a fifth primary item this phase; the tool is reachable via reciprocal links from World Clock and the other three tools, the homepage, and the sitemap. A dedicated visual/UX refinement pass followed initial functional implementation (coherent source-moment block, a merged hour:minute time instrument, a divided Date/Time surface, refined ambiguous/nonexistent-time states — see [UI-UX.md](UI-UX.md)) and has since passed human visual/interaction review on both desktop and mobile, in both hour formats, including the ambiguous- and nonexistent-time flows; this checkpoint is closed — see [FEATURES.md](FEATURES.md).

## Phase 6 — Design system expansion (in progress)

Analog stopwatch/clock faces, additional themes and accent colours, movable/resizable/lockable widgets. Builds on the Phase 1 token system. Planned (6A, approved) as six gated sub-phases, each reviewed before the next begins: 6B (timepiece geometry + SVG foundation) → 6C (Analog Stopwatch integration into `/stopwatch`, as a Digital/Analog mode — no new route) → 6D (World Clock Local-hero analog option) → 6E (additional Precision-family faces — Minimal, Classic — plus a curated accent-colour system: Ember, Precision Blue, Emerald, Graphite) → 6F (Focus-workspace movable/resizable/lockable widget, Stopwatch only) → 6G (cross-tool refinement + checkpoint).

**Phase 6B (complete):** pure hand-angle geometry (`lib/timing/angle.ts`, `analog-stopwatch.ts`, `clock-hands.ts`, unit tested) and the Precision face's SVG rendering foundation (`components/analog/`: `AnalogHand`, `PrecisionDial`, `PrecisionAnalogStopwatch`) — the main 60-second sweep hand, a restrained 30-minute subdial (a Phase 6A amendment to the original no-subdial plan, so the face reads as a chronograph rather than an ordinary clock), and analog-clock hand-angle math for Phase 6D.

**Phase 6C (complete — analog-stopwatch checkpoint closed):** wires the Phase 6B foundation into `/stopwatch` as a Digital/Analog display-mode toggle (`DisplayModeToggle`, `StopwatchDisplay`'s new `mode` prop, `useStopwatchDisplayMode`) — Digital remains the default; the mode is a persisted display preference (`igniwatch-stopwatch-display-mode`), never stopwatch state, so switching it never starts/pauses/resumes/resets the stopwatch or touches elapsed time/laps. Analog mode pairs the Precision face with a digital elapsed-time companion beneath it (reusing the existing formatters, never a second implementation), since the cyclic 30-minute subdial alone can't disambiguate `>30`/`>60` minutes and the dial itself carries no accessible information on its own. Reuses the existing `useFocusView`/Fullscreen behavior, keyboard shortcuts, and controls entirely unchanged. No new route, no new dependency, no new timing loop — the analog face reads the exact same `elapsedMs` `useStopwatch` already produces. `/world-clock` is untouched. Three human review rounds shaped the final Precision face: the first approved the page integration/layout outright and asked for a visual refinement of the face itself; the second confirmed that direction and asked for a polish pass on specific numeral/hand/label collisions and the digital companion's typeface; the third approved the main dial outright and asked for a final minute-subdial legibility pass — see "Human-review refinement #1", "#2", and "#3" in [UI-UX.md](UI-UX.md). The fourth screenshot approved the result with no further changes requested; this checkpoint is closed.

Phase 6D (World Clock analog option), 6E (additional Precision-family faces and the curated accent-colour system), and 6F (Focus-workspace movable/resizable/lockable widget) remain not started — see the Phase 6A plan above.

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
