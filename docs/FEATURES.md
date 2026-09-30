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
| Analog stopwatch face | Done — Phase 6B/6C (Digital/Analog mode toggle, "Precision" face); human-reviewed and approved across three refinement rounds; see [ROADMAP.md](ROADMAP.md) |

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

## Phase 5 — World Clock (complete) / Time Zone Converter (complete)

| Feature | Status |
|---|---|
| Curated bundled city/IANA-time-zone directory (`lib/timezone/city-directory.ts`, ~200 cities) | Done — unit tested, including validating every zone against the runtime via `Intl.DateTimeFormat` construction |
| City search (prefix/substring/alias/country, case- and diacritic-insensitive, deterministic ordering) | Done — unit tested |
| Local time-zone detection (`Intl.DateTimeFormat().resolvedOptions().timeZone`, safe fallback, never geolocation) | Done — unit tested |
| Time-zone formatting utilities (local time, date, UTC offset, optional abbreviation, difference from a reference zone, Yesterday/Today/Tomorrow, 12/24-hour default) | Done — unit tested, including explicit DST-transition tests for real 2026 dates |
| Saved-location domain model + pure operations (add/remove/reorder, duplicate detection, 12-location max, first-visit example resolution, first-visit-vs-intentionally-empty distinction) | Done — unit tested |
| Low-frequency (~1Hz) wall-clock source (`lib/timing/clock-store.ts`, `wallClockStore`) | Done — now consumed by `use-world-clock.ts` |
| Minimal local-storage abstraction (`lib/storage/`) | Done — now consumed by `use-world-clock.ts`; other tools keep their existing inline approach unchanged |
| `/world-clock` route with SEO content | Done |
| Local time hero (auto-detected zone, hours/minutes/seconds, truthful zone label — never a guessed city) | Done |
| Saved-location list (city, country, time, date, UTC offset, difference from Local, Yesterday/Tomorrow) | Done — a divided list, not a card grid |
| First-visit example locations (New York/Dubai/Tokyo, filtered against Local's zone) | Done |
| Add City search (accessible combobox dialog, keyboard navigation, duplicate/limit handling, no network request) | Done |
| Edit mode (reorder via Move up/down, remove) — keyboard-accessible, no drag-and-drop dependency | Done |
| 12-hour/24-hour format toggle (locale default, persisted override) | Done |
| Persistence (saved locations, hour format); Local zone and UI/dialog state never persisted | Done |
| Navigation, homepage, sitemap, reciprocal internal links | Done |
| Wall-time resolution engine (`lib/timezone/wall-time.ts`) — exact/ambiguous/nonexistent/invalid, supported years 2000–2100 | Done — unit tested, including real verified DST ambiguity/nonexistence cases, a 30-minute non-standard transition (Australia/Lord_Howe), and a 24-hour date-line jump (Pacific/Apia) |
| Converter target/source domain models (`converter-target.ts`, `converter-source.ts`) | Done — unit tested; deliberately not a reuse of World Clock's `SavedLocation` (smaller max, no example-seeding) |
| `/time-zone-converter` route with SEO content | Done — passed human visual/interaction review on desktop and mobile |
| Source selection (Local default, truthful label; change to any directory city; return to Local) | Done |
| Up to 5 targets — add/remove/reorder, duplicate detection, limit clearly communicated | Done — deliberately smaller than World Clock's 12 |
| First-visit example targets (New York/Dubai/Tokyo, filtered against the source zone); intentionally-empty list stays empty on reload | Done |
| Date input (native, bounded to 2000–2100) with Today/Tomorrow quick actions computed in the source zone's calendar | Done |
| Time input (custom hour/minute fields respecting the 12/24-hour preference, no seconds) with a Now action | Done |
| Default time on first load: current source-zone time rounded up to the next 5-minute boundary, with correct midnight/date rollover | Done — unit tested (`lib/timezone/default-wall-time.ts`) |
| Live, input-gated conversion (no Convert button; no stale result shown during incomplete/mid-edit input) | Done |
| Ambiguous-time UI — both verified occurrences shown with numeric UTC offsets, no abbreviations, no pre-selected default, choice cleared automatically on any source/date/time change | Done |
| Nonexistent-time UI — plain-language explanation generated from the engine's real transition data, "Use next valid time" correction | Done |
| Result list (destination, converted time/date, Previous/Same/Next day relative to the *source* date, offset difference) | Done — visually related to World Clock's divided list, reworked for a task-oriented result |
| Shared 12/24-hour preference with World Clock (same storage key, not a second one) | Done |
| Persistence (source, targets); arbitrary date/time and ambiguity choice deliberately never persisted | Done |
| Reciprocal internal links (World Clock and the other three tools ↔ Converter), homepage card, sitemap entry | Done |
| Primary navigation item | Deliberately not added this phase — reachable via reciprocal links, homepage, and sitemap; see [ROADMAP.md](ROADMAP.md) |
| Day/night indication | Deferred — a simplistic fixed-hour heuristic was considered and rejected as potentially misleading about sunrise/sunset accuracy it doesn't have; may be revisited with a genuinely accurate approach later |
| Analog clock face | Deferred to Phase 6, per existing scope boundary |
| URL/query-parameter sharing of a conversion | Deferred — not part of the MVP brief |
| Swap (source ↔ a target) | Deferred — ambiguous with multiple targets; not part of the MVP brief |

## Phase 6 — Design system expansion (Phase 6E complete; Phase 6F COMPLETE — 6F1-6F5 Focus Workspace, Digital and Analog, pointer and keyboard, all human-approved)

| Feature | Status |
|---|---|
| Timepiece hand-angle geometry (`lib/timing/angle.ts`, `analog-stopwatch.ts`, `clock-hands.ts`) | Done — unit tested, Phase 6B |
| Precision face SVG foundation (`components/analog/`) | Done — Phase 6B |
| Analog stopwatch face, wired into `/stopwatch` as a Digital/Analog mode | Done — human-reviewed and approved, Phase 6C checkpoint closed |
| Analog clock face (World Clock, Local hero only) | Done — Phase 6D2/6D3/6D4 checkpoint closed; human-visually-approved and human-verified hydration-safe in a real browser (persisted display mode, saved locations, hour format all restore correctly after a full reload); saved-city rows remain digital, unmodified |
| `AnalogFace`/`AnalogAccent` domain model + four independent hydration-safe persisted preferences (Stopwatch/World Clock face and accent) | Done — Phase 6E2 |
| Minimal analog face — World Clock | Done — Phase 6E3/6E3.1; **human-visually-approved and frozen** |
| Minimal analog face — Stopwatch | Done — Phase 6E3/6E3.1/6E3.2 (includes a restrained, Minimal-specific minute-subdial prototype); **human-visually-approved and frozen** |
| Precision/Minimal face selector, wired to the Phase 6E2 face stores | Done — Phase 6E3 |
| World Clock mobile control grouping (city management / display settings / analog customization) | Done — Phase 6E3.3; no analog face geometry changed |
| Classic analog face — Stopwatch (1-12 numeral ring relabeled 5-60, tapered hands, Classic-specific minute subdial) | Done — Phase 6E4/6E4.1; **human-visually-approved and frozen** (desktop light + mobile) |
| Classic analog face — World Clock (1-12 numeral ring, tapered hour/minute hands) | Done — Phase 6E4/6E4.1; **human-visually-approved and frozen** (desktop light + mobile) |
| Face selector exposes Precision / Minimal / Classic | Done — Phase 6E4; three-option mobile fit human-verified at the approved viewport |
| Analog accent CSS/token foundation (`--analog-accent` semantic axis, Precision Blue/Emerald/Graphite starting values, all six faces migrated to `stroke-analog-accent`/`fill-analog-accent`) | Done — Phase 6E5.2; **human zero-regression spot-check passed** (Ember unchanged on both instruments, no global recolouring) |
| Accent colour selector UI + wiring — Stopwatch (`AnalogAccentSelector`, four curated swatches, `useStopwatchAnalogAccent`) | Done — Phase 6E5.3; **human real-browser visual review passed** (all four accents on Classic Stopwatch, desktop light, approved without colour changes; selector sizing/selected-ring/spacing approved as-is) |
| Accent colour selector UI + wiring — World Clock (reuses the same `AnalogAccentSelector`, `useWorldClockAnalogAccent`) | Done — Phase 6E5.4/6E5.5; **human real-browser visual review passed** (desktop: Classic + Precision Blue, Classic + Graphite, both approved, no geometry regression, global brand accent unaffected; mobile: Classic + Precision Blue approved, four-row layout fits cleanly) |
| **Phase 6E checkpoint** | **COMPLETE** — all three faces and all four accents human-visually-approved on both tools, desktop and mobile; see [ROADMAP.md](ROADMAP.md) |
| Focus Workspace — architecture/UX plan (Stopwatch only, extends the existing `useFocusView`, hybrid geometry representation approved) | Done — Phase 6F1 (planning only, no code) |
| Focus Workspace — geometry domain model + hydration-safe persistence foundation (`lib/workspace/workspace-geometry.ts`, Digital/Analog independent stores) | Done — Phase 6F2 |
| **Digital Focus Workspace — movable, resizable, lockable Stopwatch widget** (drag/resize/lock/reset-layout controls; continuous 48-176px digit resizing responding to both width and height; fixed-size Stopwatch action capsule; gesture-scoped RAF-coalesced, React-state-free live delivery; commit-once-per-gesture persistence surviving exit/re-entry and page refresh; mobile keeps the unchanged centered Focus view; "Focus workspace"/"Exit focus workspace" entry-exit terminology) | **COMPLETE — Phase 6F3 (6F1-6F3.7), fully human-approved**: performance, visual composition at min/default/max size, control positioning, discoverability, lock behaviour, persistence, and mobile behaviour all manually verified in a real browser. See [ROADMAP.md](ROADMAP.md)/[ARCHITECTURE.md](ARCHITECTURE.md) for the full final architecture |
| **Analog Focus Workspace — movable, resizable (aspect-locked/square), lockable dial widget** (reuses the Digital `WorkspaceWidget`/gesture/RAF architecture unmodified via a second, independent instance; `ANALOG_WIDGET_CONSTRAINTS.lockAspectRatio` keeps the widget perfectly square, min 280×280 (revised up from an initial 220×220 after human review found the dial visually subordinate to the fixed action capsule at that size)/default 440×440/max 600×600; only the dial itself continuously resizes — eyebrow/companion readout/Stopwatch controls stay fixed; all three faces and all four accents work unmodified; independent persistence via the existing `igniwatch-stopwatch-workspace-analog` store) | **COMPLETE — Phase 6F4 (6F1-6F4.1), fully human-approved**: visual composition at default (dial as hero element), performance (resize/sweep-hand/Move smoothness while running), aspect ratio (perfectly circular, no distortion), minimum (280×280), maximum (600×600), lock, Reset Layout, persistence, Digital/Analog independence, all three faces and all four accents, and mobile behaviour all manually verified in a real browser. See [ROADMAP.md](ROADMAP.md)/[ARCHITECTURE.md](ARCHITECTURE.md) |
| **Keyboard-operable Move/Resize** (arrow-key move/resize model — Digital and Analog) | **COMPLETE — Phase 6F5, fully human-approved.** Arrow keys on the focused Move/Resize handle nudge/resize by 10px, 50px with Shift; Digital keeps independent width/height axes, Analog resolves any direction to a single square scalar (reusing the existing lockAspectRatio delta-averaging); no RAF/live-gesture machinery, each press commits once through the existing persisted workspace state; locked workspaces have no keyboard bypass, since the handles simply aren't rendered. Accessible names renamed to "Move workspace"/"Resize workspace"/"Lock workspace"/"Unlock workspace"/"Reset workspace layout" with matching `title` tooltips and a screen-reader-only keyboard instruction. Digital and Analog keyboard Move/Resize, Lock/Unlock (no bypass), keyboard-set persistence (exit/re-entry and full refresh), and the accessible terminology have all been manually verified in a real browser. See [ROADMAP.md](ROADMAP.md)/[ARCHITECTURE.md](ARCHITECTURE.md) |
| **Phase 6F checkpoint** | **COMPLETE** — 6F1 (planning) through 6F5 (keyboard control & accessibility) are all implemented and human-approved for both Digital and Analog, pointer- and keyboard-operable; see [ROADMAP.md](ROADMAP.md) |
| Countdown/Pomodoro Focus Workspace | Not started — deliberately deferred pending a future decision to extend beyond Stopwatch; not part of Phase 6F's approved scope |

## Phase 7 — Reminders & Alarms (7A planning COMPLETE and human-approved; 7B/7B.1 scheduling/persistence domain COMPLETE and human-approved; 7C1 Alarm management UI COMPLETE and human-approved — desktop and mobile; 7C2 Alarm Ringing Runtime COMPLETE and human-approved; 7D Missed Occurrences + Browser Notifications COMPLETE and human-approved; 7E Reminders COMPLETE and HUMAN APPROVED in full — 7E.1 through 7E.7 all complete; 7F not started)

| Feature | Status |
|---|---|
| Product + architecture plan (Alarm/Reminder definitions, shared `lib/scheduling/` domain model, three-way time model incl. relative reminders, occurrence identity, multi-due coordinator, browser-reality limitations, persistence schema, notification/audio-reuse boundary, route/nav recommendation, staged 7B-7F sequence) | **Done — Phase 7A**, human-approved; see [ROADMAP.md](ROADMAP.md)/[ARCHITECTURE.md](ARCHITECTURE.md). No code, no dependency, no route added |
| Scheduling + persistence domain foundation (`src/lib/scheduling/`: `RecurrenceRule`, occurrence identity, bounded next-occurrence/most-recent-occurrence resolution built on the unmodified `resolveWallTime`, 5-minute-grace due/missed reconciliation, versioned/defensively-parsed persistence schema, an immutable `createdAt` creation-existence boundary, and the `createScheduledItem` creation helper) | **COMPLETE — Phase 7B, hardened by 7B.1, fully human-approved** (lint/typecheck/124 tests/build all pass). No route, no UI, no dependency, no audio/Notification code — see [ARCHITECTURE.md](ARCHITECTURE.md) |
| Alarm management UI at `/alarms` (list, Add/Edit dialog, Once/Daily/Weekdays/Custom recurrence, optional label, sound + ring-duration reuse — 30s default, matching Countdown — enable/disable, delete with confirmation, next-occurrence display, shared 12/24h preference, `notify`-boolean-only preference with no permission request yet) | **COMPLETE — Phase 7C1, human-approved on both desktop and mobile.** No ringing, no audio coordinator, no Notification permission, no missed-alarm UI, no Dismiss/Snooze — see [ARCHITECTURE.md](ARCHITECTURE.md) |
| Alarm edit-boundary correctness (`scheduleEffectiveFrom`) — editing a recurrence to an earlier time-of-day today does not surface it as immediately Missed | **Done — Phase 7C1**, resolves the Phase 7B.1 open question; see [ARCHITECTURE.md](ARCHITECTURE.md) |
| Alarm ringing lifecycle (due coordinator, shared audio session, ringing surface, Dismiss, individually-dismissible missed-occurrence grace window) | **Done — Phase 7C2 COMPLETE and HUMAN APPROVED in full (7C2.1-7C2.6):** pure ringing-coordinator domain, runtime reconciliation + acknowledgement wiring, the visible/accessible/non-modal root-mounted ringing surface (visually refined and frozen), calendar-alarm audio integration (natural-completion audio ownership, Save-gesture priming, root audio bridge), an edge-case audit + best-effort AudioContext resume hardening, and a final end-to-end closure audit (30 invariants, no blocking defect) — verified on desktop and mobile (~399×844 CSS px) and across real-browser audio test groups — see ARCHITECTURE.md |
| Notification permission flow with fallback + missed-alarm row indicator | **Phase 7D COMPLETE and HUMAN APPROVED (7D.1-7D.5) — 7D.1** (missed-alarm row indicator + Clear, with an active-vs-missed presentation fix verified in real-browser human review). **7D.2** (notification capability detection + permission-aware, privacy-disclosing per-alarm notify toggle). **7D.3a** (notification foundation — `ActiveOccurrence.notify` snapshot + pure eligibility policy). **7D.3b** (`useAlarmNotificationBridge` runtime emission, wired into `AlarmRuntimeHost`) — the first real `new Notification(...)` call, gated on hidden document + granted permission + per-alarm `notify: true`; full human-test matrix passed (hidden-tab content, click, Dismiss/Dismiss All closing retained notifications, Sound Off independence, multiple simultaneous alarms, denied-permission fallback), with two honest platform caveats preserved (hidden→visible OS-notification closing is observed browser behavior, not an igniWatch guarantee; simultaneous Windows toast-card presentation wasn't visually proven, only the underlying application-level independence was). Retained-notification unmount-cleanup lifecycle hardened (no longer dependent on router identity). **7D.4** (edge cases + human browser testing) — simultaneous alarms and multi-tab (documented limitation) both closed; two additional human checks passed (visible→hidden live confirmation, manual OS-notification close); a real reload-within-grace audio defect was discovered, diagnosed, and fixed (a module-level "audio context ready" signal plus a page-wide one-time pointerdown/keydown priming listener, closing the gap left by Save-button-only priming), human-retested and passed. **7D.5** (final consolidation audit) — full cross-subsystem invariant audit, static architectural search, consolidated human-evidence matrix, and quality-gate re-run; no blocker found, no production code changed. See [ARCHITECTURE.md](ARCHITECTURE.md) |
| Reminders — user-facing (message/task-driven, one-time "at a date/time" + short-relative "in N minutes" only in MVP; Done/Overdue terminology; Sound Off default with optional once-only sound; kind-aware notification content) | **Phase 7E.1 COMPLETE / PRODUCT DECISIONS FROZEN** (planning/documentation only — no code). **Phase 7E.2 COMPLETE / AUTOMATED TESTS PASSING** — `REMINDER_DEFAULT_SOUND_ID`/`REMINDER_DEFAULT_RING_DURATION` constants, kind-aware notification title (`resolveNotificationContent`), kind-aware terminology helpers (`resolveOccurrenceActionLabel`/`resolvePastDueLabel`/`resolveActiveOccurrenceHeading`, not yet wired into any component), mixed-kind coordinator data verified — no management UI, no route, zero Alarm behavior changed. **Phase 7E.3 COMPLETE and HUMAN APPROVED** — a Reminders section on `/alarms` (own heading/supporting sentence/Add Reminder entry point/list/empty state) below the existing Alarms section; an independent `ReminderFormDialog` (Option C — a sibling of `AlarmFormDialog`, not an extension of it) with a required message field, a two-mode "At a date and time"/"In a duration" selector (never exposing `once`/`relative` vocabulary), a compact `DurationInput`, a sound-only `ReminderSoundMenu` (no ring-duration controls), and the existing Notify capability/permission UX reused unmodified; `ReminderRow`/`ReminderList` (message-as-hero, deterministic next-occurrence-ascending sort via the additive `sortByNextOccurrenceAscending`, enable/disable/edit/delete only — no Done/Overdue yet, that's 7E.4); `DeleteAlarmDialog` made kind-aware (byte-identical Alarm-path output); `alarms-app.tsx` filters the shared list by `kind` for both sections, so a Reminder can never leak into the Alarms list/hero or vice versa; `use-alarms.ts`'s `role="status"` announcements made kind-aware. Zero changes to `AlarmFormDialog`, `AlarmList`, `AlarmRow`, `SoundMenu`, `AlarmEnableSwitch`, or `TimeInput`. **Two genuine defects were found during human browser testing and fixed within this same subphase (Human-Test Fix Round 1), both human-retested and confirmed passing:** (1) switching the duration-editor's unit (Minutes ↔ Hours) silently reinterpreted the existing numeric value under the new unit rather than resetting it, producing an unintended duration (e.g. 27 minutes → click Hours → was 27 hours) — fixed by always resetting the value to 1 on an explicit unit change, never converting it; (2) a shared, pre-existing presentation gap (also latent in Alarm, not introduced by this phase) where an enabled `once`/`relative` item that had reached or passed its single occurrence lost its scheduled-time display (`formatAlarmDisplayTime` fell to `"--:--"` once `getNextOccurrence` correctly reported no *future* occurrence) — fixed with a presentation-only fallback that reads the stored definition directly (`formatBareClockReading` for `once`, the stored `targetInstant` for `relative`) without touching `getNextOccurrence`'s contract, due-resolution, acknowledgement, or the runtime; this also correctly fixed the identical latent issue for a ringing/past-due once Alarm's row, with zero change to `AlarmRow`'s file. All automated gates pass (256/256 focused + 924/924 full suite, lint, typecheck, build, `git diff --check`). Full 31-item human browser-test pass recorded (desktop and mobile 399×844), including confirmation that a due Reminder still displays through the existing "ALARM RINGING"/Dismiss active surface — an explicitly accepted, temporary, deferred-to-7E.4 limitation, not a defect — and that due/past-item sorting (no "next" occurrence to sort by) remains a known, accepted, deferred-to-7E.4 limitation. Stays on `/alarms`, no `/reminders` route; no daily/weekly/monthly Reminder recurrence in MVP UI (domain already supports it generically, not exposed); no Reminder history, no Snooze. **Phase 7E.4 COMPLETE and HUMAN APPROVED** — the existing single Alarm ringing runtime made kind-aware (no second runtime/store/timer, confirmed unnecessary before implementation, reconfirmed by a static architectural search at final audit: exactly one `useAlarmRuntime()` call, one `new Notification(`, one alarm-related `new AudioContext`, one `setInterval` source, zero Service Worker/Push): `AlarmRingingSurface` shows "Reminder due"/message-first hero/"Done" for an active Reminder (a calmer, muted `BellRing` treatment built from the existing `foreground-muted` token, never Alarm's warm accent), with Alarm's own presentation byte-for-byte unchanged and honest, kind-neutral wording for mixed active groups ("N items active"/"Clear all"); `ReminderRow` gained an Overdue badge + Done action reusing `AlarmRow`'s own Missed-badge pattern/combiner/active-key projection/acknowledgement primitive verbatim (only the word changes — "Overdue," never "Missed"); `sortRemindersByUrgency` resolves 7E.3's own documented sorting limitation (active → overdue → future-ascending → disabled); `isReminderCompleted` (a presentation-only filter, no persistence mutation, not applied to Alarm) hides a Done one-off Reminder from the list. Zero changes to `AlarmFormDialog`/`AlarmList`/`AlarmRow`/`AlarmEnableSwitch`/`SoundMenu`/`TimeInput`/the runtime/coordinator/due-resolution files; notification emission needed no changes (already kind-aware since 7E.2). **Human browser-test pass (15 scenarios, desktop and mobile 399×844) confirmed:** single active Reminder ("Reminder due"/message/time/Done, no Alarm wording); Done does not reappear; multiple simultaneous Reminders with independent Done + "Done all"; Done all persists across reload with the correct empty state; active-Reminder reload-within-grace correctly reconstructs "Reminder due" without accidental acknowledgement; the due → grace-expiry → Overdue lifecycle boundary, including reload; Done from an Overdue row persists across reload; simultaneous Alarm + Reminder shows the neutral "2 items active" heading with independently correct Dismiss/Done and no cross-acknowledgement; optional Reminder sound; mobile layout; and Alarm isolation throughout (Next Alarm, "Alarm ringing," Dismiss all unaffected). 29 new tests, full suite 953/953, lint/TypeScript/build/`git diff --check` all clean. **Phase 7E.5 COMPLETE and HUMAN APPROVED** — audited the entire existing notification pipeline (`resolveNotificationEligibleKeys`/`resolveStaleNotificationKeys`/`resolveNotificationContent`, `useAlarmNotificationBridge`) against every Reminder notification requirement and found it **already fully correct for Reminders with zero production-code changes needed**: eligibility is kind-agnostic by construction (never reads `.kind`), title/body were already kind-aware since 7E.2, visible-page suppression already doesn't consume the session attempt, click/close never acknowledge, Done/Dismiss cleanup is already kind-generic, Sound Off independence and Overdue exclusion are both already structural guarantees. The only genuine gap was test coverage, not implementation — closed with 15 new pure tests in the existing `notification-policy.test.ts` (no new file) proving Reminder eligibility, mixed-kind non-interference, and stale-key cleanup explicitly. Two pre-existing documentation gaps (flagged at the 7E.4 audit) were also closed: `ACCESSIBILITY.md` now documents the ringing surface's own assertive `role="alert"` pattern (retroactive, established Phase 7C2.3) and its Phase 7E.4 kind-awareness; `SECURITY.md`'s notification section now explicitly covers Reminder messages under the same local-only/disclosed-opt-in guarantees Alarm already had. Full suite 968/968 (+15), lint/TypeScript/build/`git diff --check` all clean; static search confirms zero new runtime/scheduler/notification infrastructure. **Human browser-test pass (12 scenarios, Chrome/Windows) confirmed:** visible-page suppression with no notification while visible; a correct system notification once hidden with no attempt lost; correct "Reminder · igniWatch"/message content; notification click and manual close both leaving Done still required; Sound Off + Notify producing a silent notification; Sound selected + Notify producing both audio and a notification; two simultaneous Reminders both represented by notifications and both independently actionable in-app; a simultaneous Alarm+Reminder with correctly kind-specific content and independent completion; permission-denied leaving the Reminder fully functional in-app with no notification and no crash; and reload-within-grace correctly reconstructing the still-uncompleted Reminder. Native mobile system-notification behavior was not tested (Phase 7E.4's own in-app 399×844 usability evidence carries forward unchanged). **Phase 7E.6 COMPLETE and HUMAN APPROVED** — a read-only edge-case audit (edit/delete/disable while active or Overdue, once/relative boundaries, occurrence identity, simultaneous items, reload, audio ownership, notification edge interactions, permission changes, multi-tab/browser-closed documentation accuracy, accessibility/performance/security) found **no production-code defect**; every invariant traced to an already-tested kind-agnostic mechanism, a deliberately-approved documented limitation, or a low-risk coverage gap. Closed 2 new tests (`ringing-coordinator.test.ts`: an explicit Reminder-kind edit/delete/disable-while-active proof; two simultaneous occurrences surviving one's deletion across continued ticks) and one stale documentation correction. **Two rounds of targeted human testing (5 scenarios), all PASS, confirmed no defect:** delete/edit-while-active matching the automated proof exactly; the grace-period "active beats Overdue" invariant (a Reminder left active well past its 5-minute grace window correctly kept showing "Reminder due" throughout the live session — grace gates entry into the active state, never eviction from it — and a reload correctly reconstructed it as Overdue); and Overdue-edit semantics (a message-only edit updates the Overdue row live while preserving the same occurrence; a schedule-changing edit correctly clears the stale Overdue state, and the newly-resolved future occurrence activates from the edited definition, with Done persisting normally afterward). Full suite 970/970, lint/TypeScript/build/`git diff --check` all clean, zero new infrastructure. **Phase 7E.7 COMPLETE** — the final Phase 7E consolidation audit re-verified every frozen invariant end-to-end against the current codebase, found zero production defect and zero required new test, consolidated the human evidence from 7E.3-7E.6 into one summary, reconfirmed zero Alarm regression, and closed with a documentation-only checkpoint. **Phase 7E — Reminders — is COMPLETE and HUMAN APPROVED in full** (7E.1 through 7E.7). Reminder MVP final state: once/relative-only creation (no recurring UI), required message, Sound Off default with optional once-only sound, Notify OFF default with the existing explicit-gesture permission flow, Done/Done all, Overdue (never Missed), one-time completion with no history, kind-aware active/notification presentation, zero duplicate scheduling/runtime/notification infrastructure, `/alarms` only — no `/reminders`. See [ARCHITECTURE.md](ARCHITECTURE.md) |
| Snooze | **Approved deferral** beyond MVP — not implemented 7B-7F; see [ARCHITECTURE.md](ARCHITECTURE.md) |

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
