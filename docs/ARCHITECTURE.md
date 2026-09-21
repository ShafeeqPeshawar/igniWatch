# Architecture

## Status

Phase 1, Phase 2 (Stopwatch), Phase 3 (Countdown Timer), Phase 4 (Pomodoro Timer), and Phase 5 (World Clock and Time Zone Converter) are complete: `/world-clock` and `/time-zone-converter` are both implemented end-to-end (foundation, domain engine, hook, UI), have both passed human visual/interaction review, and are both checkpointed — see below and [ROADMAP.md](ROADMAP.md). Installed: Next.js 16.3.5 (App Router, Turbopack), React 19.2.8, TypeScript 5 (strict), Tailwind CSS v4, ESLint 9 (flat config, `eslint-config-next`), lucide-react, Vitest 5. No dependencies were added in Phase 3, Phase 4, or Phase 5. Package manager is npm; no workspaces/monorepo tooling. Hosting is still undecided — see Hosting below.

## Framework decision

**Next.js (App Router) with TypeScript.** Approved as the foundation for igniWatch.

Rationale: each tool page (`/stopwatch`, `/countdown-timer`, `/world-clock`, etc.) is mostly static content and copy wrapped around one focused interactive widget. This is an ideal fit for Server Components rendering the static shell and a small Client Component owning only the ticking widget. Next.js provides the Metadata API, `sitemap.ts`/`robots.ts`, image optimization, and font self-hosting out of the box, and its Route Handlers give a path to future backend needs (accounts, sync, shareable timers) without standing up a separate service prematurely.

Alternatives considered and rejected for now:

| Option | Why not chosen |
|---|---|
| Vite SPA (client-only) | Fights the core SEO requirement directly; no first-response HTML for crawlers. |
| Astro + islands | Excellent minimal-JS output; a legitimate alternative if JS payload becomes the dominant concern later. Not chosen now because the product is a cohesive React design system rather than mostly-static content pages with isolated islands. |
| Remix / React Router v7 | SSR-first, but static generation is less first-class than Next's for content-heavy tool pages. |
| SvelteKit | Strong performance profile but abandons the React ecosystem without a clear justification here. |

This decision can be revisited if a specific, demonstrated problem (e.g. JS payload size) makes it worth the cost — not speculatively.

## Rendering strategy

- Tool pages are statically generated (SSG) by default. Content and metadata are known at build time.
- ISR is reserved for future features that need periodic refresh without a full rebuild (e.g. content updates), and is not used until such a feature exists.
- Server-side rendering for genuinely dynamic, per-request content (e.g. future shared/synced timers) is introduced only when that feature is built.
- Interactive widgets (the actual stopwatch/timer/clock) are Client Components, scoped as narrowly as possible so ticking state never triggers re-renders of the static page shell.

## Application structure

Single Next.js application. Not a monorepo. A monorepo (e.g. pnpm workspaces + Turborepo) would be justified once there is a second consumer of shared code — for example embeddable widgets shipped as a separate build target. Introducing that structure before it's needed would be premature scaffolding around code that doesn't exist yet; this decision is revisited when embeds (a Phase 10+ differentiator) are actually scoped.

Actual layout as of Phase 4 (grows over subsequent phases):

```
igniwatch/
  src/
    app/                    # Next.js routes, layout.tsx, globals.css (design tokens), robots.ts, sitemap.ts
      stopwatch/             # /stopwatch route: metadata + page composition only
      countdown-timer/        # /countdown-timer route: metadata + page composition only
      pomodoro-timer/          # /pomodoro-timer route: metadata + page composition only
      world-clock/             # /world-clock route: metadata + page composition only
      time-zone-converter/      # /time-zone-converter route: metadata + page composition only
    components/
      ui/                   # foundational primitives: Button, Container, Card
      theme/                # ThemeProvider, ThemeToggle, ThemeScript (no-flash inline script)
      layout/                # SiteHeader, SiteFooter, MobileNav
      home/                  # Phase 1 shell-only sections: Hero, FeaturePreview, ClockPreview (static, decorative)
      stopwatch/              # /stopwatch UI: StopwatchApp, StopwatchDisplay, StopwatchControls, LapList, ShortcutsHint, SEO content
      countdown/               # /countdown-timer UI: CountdownApp, CountdownDisplay, CountdownControls, DurationPresets, DurationEditor, SEO content
      pomodoro/                # /pomodoro-timer UI: PomodoroApp, PomodoroDisplay, PomodoroControls, SessionPresets, SessionPlanEditor, SessionProgress, SEO content
      world-clock/             # /world-clock UI: WorldClockApp, LocalClockHero, LocationList/Row, AddCitySearch, HourFormatToggle, SEO content
      converter/                # /time-zone-converter UI: ConverterApp, SourcePanel, TimeInput, LocationSearchDialog, AmbiguousChoice, NonexistentNotice, TargetResultList/Row, SEO content
      audio/                   # SoundMenu — genuinely shared UI once Pomodoro needed the same popover Countdown built, relocated from components/countdown/
    hooks/                    # use-stopwatch, use-countdown, use-pomodoro, use-world-clock, use-time-zone-converter, use-{stopwatch,countdown,pomodoro}-shortcuts, use-focus-view (shared), use-completion-sound
    lib/
      site-config.ts         # site name, description, nav, canonical URL
      timing/                 # framework-agnostic domain logic + unit tests: stopwatch.ts, countdown.ts, pomodoro.ts, format.ts, clock-store.ts
      audio/                   # Web Audio completion-sound synthesis (no assets, no dependency on lib/timing)
      dom/                     # isTypingTarget — extracted once a third shortcut hook (Pomodoro's) needed the same check
      timezone/                # city-directory.ts, resolve-local-timezone.ts, timezone-format.ts, saved-location.ts — all unit tested, backs /world-clock
      storage/                 # a minimal safe-localStorage wrapper, used by use-world-clock.ts (see Persistence below)
  public/
  docs/
```

`lib/timezone` and `lib/storage` (as a dedicated module — see Persistence below for the one small exception) are still intentionally not scaffolded — they're created with the phases that need them (World Clock, and whatever first needs broader local persistence), per the dependency/structure policy below. `components/widgets/` from the original Phase 1 sketch was renamed to per-tool folders (`components/stopwatch/`, `components/countdown/`, `components/pomodoro/`, and so on for future tools) once real tools existed to organize around — a naming detail, not an architectural change.

The governing discipline: **domain/timing logic lives in `lib/`, is framework-agnostic, and is unit-testable without React.** Components stay thin and presentational. This is what protects timer accuracy and keeps re-renders scoped, and it is enforced by folder convention rather than a package boundary until a real cross-application reuse need justifies a monorepo.

## Timing engine principles

- Timer/stopwatch accuracy is computed from wall-clock timestamps (`Date.now()` / `performance.now()`), never by counting render or interval ticks.
- State is recalculated on `visibilitychange` to correct for throttling that occurs while a tab is backgrounded (see [PERFORMANCE.md](PERFORMANCE.md)).
- The timing engine has no dependency on React and is designed to be unit-tested in isolation.

**Reference implementation (`src/lib/timing/stopwatch.ts`, Phase 2):** every engine function is a pure function of `(state, now)`, where `now` is passed in by the caller rather than read internally — this is what makes the engine trivially unit-testable with literal numbers instead of fake timers (see `stopwatch.test.ts`). The state machine (`idle` → `running` ⇄ `paused`) refuses invalid transitions by returning the input state unchanged (e.g. `reset` is a no-op while `running`), so illegal transitions can never corrupt state, in the engine or in the UI that calls it.

On the React side (`src/hooks/use-stopwatch.ts`), reading `Date.now()` directly during render or inside a `setState` updater function is an anti-pattern — both make the render/update impure, which React 19's stricter `react-hooks` lint rules (`react-hooks/purity`, `react-hooks/set-state-in-effect`) now catch. The pattern used instead:
- A shared external "clock" store (`useSyncExternalStore`) that only runs its `requestAnimationFrame` loop while at least one stopwatch is actually running, and whose `getSnapshot` returns a timestamp captured at the last tick rather than calling `Date.now()` on every read.
- Action handlers (start/pause/resume/lap) capture `Date.now()` once in the event handler itself, then close over that constant inside the `setState` updater — the updater stays pure.
- State that depends on props/state from a previous render (e.g. the stopwatch's screen-reader announcement, which fires only on discrete start/pause/lap/reset transitions) is derived by comparing against a `useState`-tracked previous value directly in the render body, not via a `useEffect` that calls `setState` — the pattern React's own docs recommend, since it avoids an extra committed render before an effect would otherwise correct it.

This pattern is the template for every future ticking display (countdown timer, clocks) — reach for it rather than re-deriving the same fix.

**Countdown (`src/lib/timing/countdown.ts`, Phase 3):** same discipline, adapted for a deadline instead of an elapsed-time origin — `targetEndAt` (a timestamp) replaces the stopwatch's `startedAt`, and `remainingMs` is the frozen/authoritative value whenever not running (mirroring `accumulatedMs`). One genuinely new piece: unlike the stopwatch (which never needs to change its own status without a user action), a countdown must detect *on its own* that the deadline has passed and transition `running → completed`. `tickCountdown(state, now)` does that as a pure, idempotent function — it returns the *same object reference* when nothing has changed, which `use-countdown.ts` uses to decide, during render, whether to call `setState` at all (the same "adjust state during render" pattern as the stopwatch's announcements, extended from "derived display text" to "derived status transition"). This is deliberately not a `useEffect` — see the reasoning above.

**Pomodoro (`src/lib/timing/pomodoro.ts`, Phase 4):** a genuinely new engine rather than a reuse of `countdown.ts`, because a Pomodoro session has state a single countdown has no concept of — a phase sequence (`focus` / `short-break` / `long-break`) and a distinction between a phase merely *elapsing* and one being *credited as completed work*. `PomodoroStatus` adds a fifth status, `awaiting-start`, to the countdown's four: when a phase completes, the engine does not automatically start the next one — it loads the next phase at its full duration (`remainingMs = <phase>Ms`, `targetEndAt = null`) and waits in `awaiting-start` for an explicit `beginNextPhase` action, unless the user's Auto-start preference is on. This is what makes "the next phase is known but not running" a first-class engine state rather than something the UI has to fake.

The long-break rule is structural, not a stored frequency: `completePhase(state, completionTime, wasSkipped)` increments `focusPeriodsElapsed` on every focus completion and compares it against `plan.focusSessionsTarget` — the *final* focus period routes to `long-break`, every other one routes to `short-break`, and completing a `long-break` always routes straight to `completed` (a long break, by construction, only ever follows the final focus period). An earlier design considered a separate `LONG_BREAK_FREQUENCY`-style setting (a break after every *N* sessions, independent of "is this the last one") and rejected it as unnecessary complexity once the actual product rule ("the final focus block gets the long break") was made explicit — there is no such setting anywhere in the implementation.

`wasSkipped` is the parameter that keeps Skip from corrupting the session: `focusPeriodsElapsed` (which drives phase sequencing and session completion) always advances on a focus completion, skipped or not, but `completedFocusSessions` (the counter the completed-state summary reads) only advances when `wasSkipped` is false. A session where every focus period was skipped still reaches `completed` via the long break, correctly reporting zero completed sessions and zero focused minutes — verified directly in `pomodoro.test.ts` rather than left as an inference from the two-counter design.

`tickPomodoro(state, now, autoStart)` resolves exactly one completed phase when `autoStart` is false (mirroring the countdown's single `running → completed` transition), and chains forward through as many boundaries as `now` has actually passed when `autoStart` is true — each subsequent phase's deadline is computed from the *previous phase's exact boundary* plus its own duration, never re-derived from `now`, so a tab backgrounded across several phases resolves to the correct settled state with no accumulated drift. This chaining is exercised directly with literal boundary timestamps in `pomodoro.test.ts`, not real-time waiting.

**World Clock domain layer (`src/lib/timezone/`, Phase 5):** a genuinely different problem from `lib/timing`'s engines above — there's no running deadline or elapsed-time state machine here, just pure functions that read a supplied timestamp against a supplied IANA zone. Four modules, each independently unit tested with literal timestamps and explicit zone strings, never real "now": `city-directory.ts` (a curated, bundled ~200-city directory mapping city+country to a real IANA zone, plus case/diacritic-insensitive search — no external geocoding/timezone API, see Dependency policy below); `resolve-local-timezone.ts` (wraps `Intl.DateTimeFormat().resolvedOptions().timeZone`, never geolocation, never persisted — see Persistence below); `timezone-format.ts` (offset, formatted time/date, an optional named abbreviation, Yesterday/Today/Tomorrow, difference-from-a-reference-zone, and a truthful `humanizeTimeZoneLabel` for display, all derived from `Intl.DateTimeFormat`/`formatToParts` rather than any hand-rolled DST logic); and `saved-location.ts` (the pure, framework-independent add/remove/reorder/duplicate-detection/example-resolution/initial-resolution operations `use-world-clock.ts` calls, kept thin and pure the same way `pomodoro.ts`'s transition functions are). `/world-clock`'s route, hook, and components are covered in "World Clock UI" below.

**World Clock UI (`src/hooks/use-world-clock.ts`, `src/components/world-clock/`, Phase 5):** the hook is thin composition over the domain layer above — it owns `locations`/`hourFormat` React state and the wall-clock subscription, and every actual decision (can this city be added, is it a duplicate, what should the initial list be) is delegated to a pure function from `lib/timezone`, never reimplemented inline. The Local time zone is deliberately **not** React state: `resolveLocalTimeZone()` is called fresh on every render rather than cached, so a page left open across an OS timezone change resolves correctly on the next render without polling. Reused unchanged from earlier tools: the SEO-content shape, the Server/Client Component route split, and — inside `AddCitySearch`'s modal dialog — the exact Tab-wrap decision (`getFocusWrapTarget`) `useFocusView` already uses for its own fallback overlay, imported directly rather than reimplemented, since it's the identical problem (trap Tab within a set of focusable elements) applied to a different container. Built fresh: the accessible combobox pattern for city search (labeled input, `role="listbox"`/`"option"`, `aria-activedescendant`, arrow-key navigation, Enter-to-select), since nothing existing solved that problem; and a `now === 0` guard in the display components specifically for the one pre-hydration render pass, so the static/SSR HTML shows a neutral placeholder ("--:--") instead of formatting the Unix epoch into a misleading real-looking time — a problem unique to a wall-clock *time-of-day* display that the other tools' elapsed/remaining-duration displays never had (their zero-state, e.g. an idle stopwatch's "00:00.00", is already a legitimate value).

`SiteHeader`/`MobileNav` were simplified once World Clock went live: `primaryNav` (`lib/site-config.ts`) no longer has a "coming soon" entry (`World Clock` now has a real `href`, like every other item), so the conditional "disabled nav item with a Soon badge" branch both components carried became genuinely dead code — TypeScript's own narrowing confirmed this (the branch's type collapsed to `never`) rather than it being a stylistic call. Both components now render every `primaryNav` item as a plain `Link` unconditionally.

**World Clock vs. Time Zone Converter — two intentionally different models, not two implementations of the same idea (Phase 5):** World Clock answers "what time is it *now*, in these places?" — it starts from a known instant (`Date.now()`, read at a low frequency) and only ever formats it into different zones via `timezone-format.ts`. The Time Zone Converter answers a different question: "what real instant does *this arbitrary local wall time* represent, in this zone?" — it starts from a wall-clock reading with no instant attached yet and must resolve one before any target formatting can happen at all. The pipeline is one-directional and never runs backward:

```
WALL TIME (year/month/day/hour/minute + source IANA zone)
        ↓  resolveWallTime (src/lib/timezone/wall-time.ts)
RESOLUTION (exact | ambiguous | nonexistent | invalid)
        ↓  explicit choice if ambiguous; correction if nonexistent
ABSOLUTE INSTANT (a real UTC timestamp, verified — see below)
        ↓  timezone-format.ts (the same formatting utilities World Clock uses)
TARGET FORMATTING (per target zone: time, date, offset, day relationship)
```

Only a genuinely resolved, unambiguous instant ever reaches target formatting — an ambiguous wall time produces no target conversion at all until the user picks an occurrence, and a nonexistent one produces none until corrected, by design (see the DST result states below).

**Time Zone Converter domain layer (`src/lib/timezone/wall-time.ts`, `converter-target.ts`, `converter-source.ts`, `default-wall-time.ts`, Phase 5):** a fundamentally different direction from every other `lib/timezone` module. `timezone-format.ts` only ever formats an *already-known* instant; `wall-time.ts` goes the other way — given an arbitrary local wall-clock reading (year/month/day/hour/minute) and an IANA zone, it must decide what real instant(s), if any, that reading corresponds to. This is where DST ambiguity (a fall-back hour, read twice) and nonexistence (a spring-forward gap, read never) actually live, and picking an offset without detecting these would produce a confidently wrong answer.

No dependency, no Temporal, no polyfill. `typeof globalThis.Temporal` was checked directly against this project's actual Node runtime while designing this module: `"undefined"` on Node v24.19.0. Since Next.js builds/SSRs in Node and the domain layer must run in the same Node/Vitest environment for deterministic testing, Temporal cannot be relied on today regardless of current browser rollout — which was not separately verified from this environment and is called out as such rather than assumed.

`resolveWallTime(parts, timeZone)` never trusts offset arithmetic alone: every candidate instant is only accepted after reformatting it back through `Intl` and confirming the wall-clock fields reproduce exactly. A "nonexistent" result isn't "no offset was found" — it's "every plausible offset was tried and none reproduce this wall time," which is the actual definition of nonexistence. Candidates come from sampling the zone's offset at the naive-UTC interpretation of the wall fields and that point +/-30 hours. That window's width rests on two genuinely separate, independently-checked properties (conflating them was a real flaw caught and corrected during design, not merely a documentation nicety):

1. How far the true instant can be from the naive guess — bounded by whichever of the transition's two offsets has the larger magnitude, checked against the single most extreme real transition in this project's supported zones (Pacific/Apia's 2011 date-line jump, UTC-10 → UTC+14, ~14h) with more than 2x margin to spare.
2. Whether the window could straddle two *different* transitions — checked empirically, not assumed: every IANA zone this project's city directory uses (132 zones), scanned across 2000–2036, has a minimum gap of 672 hours (28 days) between any two consecutive transitions (Pacific/Fiji). A 60-hour window cannot straddle two transitions that are never closer than 28 days apart anywhere in this dataset.

**Supported range: years 2000–2100**, enforced by `resolveWallTime` itself (`"out-of-supported-range"`), not left to the future UI to police alone. 2000 stays clear of the pre-1970s/pre-standardization era, where several zones' tzdata rules are approximate historical reconstructions rather than exact civil law; 2100 gives a century of runway for genuine future planning without implying false precision about legislated rules that don't exist yet. Both bounds, and the algorithm's extreme cases, were checked directly against this runtime's actual ICU data rather than assumed — including a genuine non-1-hour DST transition (`Australia/Lord_Howe`, a real 30-minute shift, not the usual 60) and the 24-hour Samoa date-line jump, both exercised by `wall-time.test.ts` with independently-derived expected values (established by direct Intl offset sampling and a brute-force minute-scan across the relevant window — a different method from the probe-and-verify algorithm under test, not the same algorithm checking itself).

`findZoneTransition` (bisection to one-second precision, ~17 iterations regardless of zone/date) locates the exact transition instant for nonexistent-time messaging, so a future UI can say truthfully "clocks move from 01:00 to 02:00" using the zone's own real transition data — never a hardcoded "+1 hour" guess, and never English-specific to any one country's DST convention.

`converter-target.ts` and `converter-source.ts` are deliberately **not** a reuse of World Clock's `SavedLocation`/`saved-location.ts` — the semantics differ (a converter target list is capped at 5, not 12, has its own first-visit example-seeding via `resolveExampleTargets`/`resolveInitialTargets`, and a source can be a "Local" sentinel that must never itself be persisted as a resolved zone string, exactly mirroring why `resolve-local-timezone.ts` is never cached). Reused directly and unchanged: `CityEntry`, the city directory/search, `isValidTimeZone`, and `getTimeZoneOffsetMinutes`/`formatZoneTime`/`formatZoneDate`/`getDayRelationship`/`formatDifferenceLabel`/`formatUtcOffsetLabel` for formatting a resolved instant across multiple target zones — every one of those already takes an explicit timestamp/zone with no "now" assumption baked in, so they apply to an arbitrary resolved instant exactly as well as to World Clock's "now." `default-wall-time.ts` (added alongside the UI) is the one genuinely new domain addition this round: `calendarDateInZone`/`addCalendarDays` do real calendar-day arithmetic (via `Date.UTC`'s own normalization) rather than "+/-24 hours of wall-clock time," which would be wrong across a DST boundary; `roundUpToNextFiveMinutes` rounds up only, never to nearest, and reports when rounding crosses midnight so the caller can advance the date; `defaultWallTime` composes both for the converter's first-load default. All three build on `currentWallTimeParts`, a small additive export from `wall-time.ts` exposing a technique that function already used internally — existing `wall-time.ts` tests were unaffected.

**Time Zone Converter UI (`src/hooks/use-time-zone-converter.ts`, `src/components/converter/`, Phase 5):** the hook is thin composition over the domain layer above, same discipline as `use-world-clock.ts` — every actual decision (does this wall time resolve, is it ambiguous, what's the next valid time) is delegated to `resolveWallTime`, never reimplemented. Source, targets, and the shared hour-format preference are persisted (`igniwatch-converter-source`, `igniwatch-converter-targets`, and the *existing* `igniwatch-world-clock-hour-format` key, deliberately reused rather than duplicated); the arbitrary date/time being converted and the ambiguity choice are deliberately never persisted, and the latter is cleared automatically by every source/date/time-changing handler — a stale choice from a superseded input is never silently reapplied. `LocationSearchDialog` generalizes World Clock's `AddCitySearch` pattern (parameterized for both the source picker's single-select-with-Local-option and the target picker's multi-add) as a new, separate component — World Clock's own dialog was deliberately left untouched rather than retrofitted, since extracting a shared abstraction across both would have risked its already-reviewed behavior for a benefit (avoiding ~150 lines of similar-but-not-identical dialog code) that didn't clearly outweigh that risk; the new component is written cleanly enough to be adopted there later if a third consumer ever needs it, mirroring how `SoundMenu` was relocated only once Pomodoro genuinely needed it. Time input is custom hour/minute fields (matching Countdown's `DurationEditor`/Pomodoro's `SessionPlanEditor`), not a native `<input type="time">` — a native control renders in the browser's own locale/format, which cannot be guaranteed to match the app's own stored 12/24-hour preference; the date field, by contrast, *is* native (`<input type="date">`, bounded to the supported 2000–2100 range), since a correct, accessible custom calendar widget is a materially larger undertaking than two numeric fields for comparatively little benefit here.

One genuine discovery during this pass, unrelated to the domain logic itself: this project's ESLint config includes the React Compiler's `react-hooks/preserve-manual-memoization` rule, which — for reasons not fully root-caused — flagged several `useCallback`s in the new hook (but none of the existing ones in `use-world-clock.ts`/`use-pomodoro.ts`, which have the same superficial shape) for omitting stable `setState` setters from their dependency arrays. The fix (listing them explicitly) is harmless and correct either way, since setters are referentially stable regardless. Existing hooks were **not** retrofitted, since they don't currently trigger the rule — flagged here as a latent inconsistency worth being aware of, not treated as a defect to silently fix elsewhere.

Two correctness details worth recording: (1) zone validity is checked in tests by actually constructing `Intl.DateTimeFormat` with each directory zone, not by checking membership in `Intl.supportedValuesOf("timeZone")` — that API reports only each zone's current ICU-canonical spelling, and different runtimes disagree about which of two equally-real spellings (e.g. `Asia/Kolkata` vs the older `Asia/Calcutta`) is canonical today, so a strict-membership check would fail on perfectly valid, working identifiers depending on the runtime's ICU version. (2) Yesterday/Today/Tomorrow is computed by comparing each zone's own calendar date (year/month/day, via `formatToParts`) against the reference zone's calendar date at the same instant — never from a raw millisecond or hour delta, which would misreport the relationship for roughly half the world at any given moment.

**Shared clock store extraction:** `src/lib/timing/clock-store.ts` holds the single `requestAnimationFrame` loop originally written inline in `use-stopwatch.ts`. It was extracted, unchanged in behavior, when the countdown timer needed the identical mechanism — this is "reuse what's clearly common today," not speculative infrastructure: it existed once, a second real consumer appeared, so it moved to a shared location. `use-stopwatch.ts` was updated to import it; nothing about its exported behavior changed (verified via the existing test suite and a full build).

**A second, low-frequency sibling store (Phase 5 foundation):** `wallClockStore`, added alongside the existing 60fps `sharedClockStore` in the same file, factored through a shared `createClockStore(startTicking)` so both stores get the same subscribe-only-while-active lifecycle and tab-visibility correction without duplicating that logic. It ticks via a ~1Hz `setInterval` rather than `requestAnimationFrame` — reusing the 60fps store for a World Clock display that only ever needs whole-second precision would notify every subscriber roughly 60x more often than the display could ever show, for no benefit (see docs/PERFORMANCE.md). In both stores, the interval/frame is only ever a trigger to re-read `Date.now()` — never an accumulator — so neither can drift. Now consumed by `use-world-clock.ts`, which subscribes unconditionally for as long as the page is mounted (a world clock has no start/pause concept — it's always "running"), unlike `sharedClockStore`'s tools which only subscribe while actively running; `sharedClockStore`'s existing consumers (stopwatch, countdown, Pomodoro) are unaffected, verified by their continuing to pass unchanged.

**What was reused vs. built fresh for the countdown, and why:**
- `useFocusView` — reused completely unchanged. It was already generic (a `containerRef`, no stopwatch-specific logic), so this needed no "generalization" work at all — the right amount of reuse was already in place from Phase 2.
- The `aspect-square` + `width: fit-content` ring geometry — reused as a *technique*, reimplemented per-component (not extracted into a shared `<ProgressRing>`) because the countdown's progress math (linear drain over the full duration) and the stopwatch's (repeating 60-second sweep) are genuinely different, not just re-styled — a shared component would need a prop to switch between two unrelated behaviors, which is worse than two small, honest implementations. Revisit if a third tool needs a third variant of "ring around text."
- The three-button capsule control layout — reused as a pattern (Restart/Primary/Reset instead of Lap/Primary/Reset), not shared code, for the same reason.
- `isTypingTarget` (used by all three shortcut hooks) — was deliberately *not* extracted for Countdown (Phase 3), since it was 5 lines duplicated once. Extracted in Phase 4 to `src/lib/dom/is-typing-target.ts` once a third tool (Pomodoro) needed the identical check, per the same "extract on genuine third use" discipline as the clock store above; Stopwatch's and Countdown's shortcut hooks were updated to import it, with no behavior change.

**What was reused vs. built fresh for Pomodoro (Phase 4), and why:**
- `useFocusView`, the ring/digit geometry, and the control-capsule pattern — all reused exactly as they were for Countdown; nothing about Pomodoro's needs required changing any of them.
- `useCompletionSound` and `SoundMenu` — reused and extended (see Persistence and the audio-synthesis note below) rather than duplicated, since Pomodoro's transition/completion audio is the same underlying sound system with one additive capability (an optional ring-duration override for ordinary transitions). `SoundMenu` itself moved from `components/countdown/` to `components/audio/` — a plain relocation, its code and props are unchanged — once it had a second genuine consumer.
- The Pomodoro domain engine itself was built fresh (see Timing engine principles above), since a phase-sequence/skip-accounting state machine is a different problem from a single deadline, not a restyled countdown.

## State management policy

Default to local component state and React context only where a specific piece of state (e.g. active theme) genuinely needs to cross component boundaries. **Do not add a global state management library (e.g. Zustand, Redux) speculatively.** Introduce one only when a real, demonstrated need exists that local state and context cannot reasonably address — and record that decision here when it happens.

## Dependency policy

Every dependency must be justified by the phase currently being built, not by anticipated future need. Before adding any package: confirm the current phase actually requires it, check whether the platform (React/Next.js/Web APIs) already covers the need, and record the addition and its rationale in this file.

### Installed in Phase 1

| Dependency | Rationale |
|---|---|
| Tailwind CSS v4 | Approved styling implementation tool. Used only to express the custom design tokens in `src/app/globals.css` (colour, radius, shadow, type scale) — the visual identity is the token layer, not Tailwind's defaults. |
| lucide-react | Approved general-purpose icon library, for visual consistency across the UI (nav, theme toggle, feature cards). |

### Installed in Phase 2

| Dependency | Rationale |
|---|---|
| Vitest 5 | `src/lib/timing/stopwatch.ts` is real, non-trivial domain logic (a state machine plus elapsed-time math) that genuinely needed unit tests — the condition set in Phase 1 for adding a test runner. No React Testing Library: nothing is tested at the component level yet (see Explicitly deferred). `@types/node` was bumped from `^20` to `^24` to match the Node version actually in use, which Vitest's peer dependencies required. |

### Installed in Phase 3

None. The countdown timer's completion sounds (a curated set of six, including "off" — see `src/lib/audio/completion-sounds.ts`) are all generated via the Web Audio API, not audio assets (no licensing question, no bundle-size cost), and the selected sound persists via `localStorage` directly — see Persistence below.

Audio synthesis lives in `src/lib/audio/`, deliberately separate from `src/lib/timing/`: it's a browser-audio concern, not countdown domain logic, and `countdown.ts` has (and must keep) no dependency on it or on `AudioContext`.

**Repeating alarm (added after the initial completion-sound work):** the same `lib/audio` vs. `lib/timing` separation extends to alarm *repetition*. `src/lib/audio/alarm-schedule.ts` holds pure, framework-independent scheduling decisions (`shouldPlayAgain(state, now)`, mirroring the `(state, now) → value` shape used throughout `lib/timing` for the same reason: trivial unit testing with literal timestamps, no fake timers) — it knows nothing about `setTimeout` or `AudioContext`. `src/lib/audio/alarm-session.ts` is the thin imperative layer that actually drives real `setTimeout`s from those decisions, exposing an explicit `start`/`stop`/`isRinging` API. `start()` always calls `stop()` first, so a session can never stack a second timer alongside an existing one — this is what makes "a second completion can't stack another alarm" true by construction rather than by careful bookkeeping elsewhere. The countdown engine remains entirely unaware any of this exists.

### Installed in Phase 4

None. Pomodoro reuses Phase 3's Web Audio completion-sound system in full (see above) rather than adding anything new to produce sound.

`useCompletionSound.startAlarm` gained one additive, optional parameter (`overrideRingDuration`) so Pomodoro's ordinary phase-transition sound can play exactly once regardless of the user's stored Ring duration preference, while session completion still uses that stored preference in full — existing no-argument call sites (Countdown's) are unaffected, verified by Countdown's own passing tests and a full build.

### Installed in Phase 5

None — including for the search UI (a plain accessible combobox, not a command-palette library) and the Add City dialog's focus trap (`getFocusWrapTarget`, reused from `useFocusView`). City/time-zone data is a small bundled curated dataset (see the World Clock domain layer note above), not an external geocoding or timezone API — no network dependency, no licensing question, no offline failure mode. All correctness comes from the platform's own `Intl` implementation.

### Explicitly deferred

| Candidate | Would be justified when |
|---|---|
| Radix UI primitives | A composite accessible control (dialog, popover, slider) is actually needed. The Phase 2 stopwatch has none — its controls are plain buttons and a native `<details>` disclosure. |
| class-variance-authority | `components/ui/Button` and `Card` still have variant counts (3 and 2) small enough for a plain lookup object; add this only if that grows unwieldy. |
| React Testing Library / component tests | Still not needed: the Phase 2 refinement pass added a real piece of branching logic (the focus-view Tab-wrap decision) but it was extracted as a plain function (`getFocusWrapTarget` in `use-focus-view.ts`) and unit tested directly — no DOM/component harness required. Keep doing this (pull the decision out of the hook/component as a pure function, test that) before reaching for RTL; only add RTL once something can't reasonably be extracted this way. |
| Playwright | Deferred until there's a real user flow worth automating end-to-end. |
| `next-themes` | Not used. Theme switching (light/dark, persisted, no-flash) was hand-rolled in `src/components/theme` (~60 lines) since the problem was small enough not to justify a dependency. |

Explicitly rejected unless a specific need overrides this later: moment.js (native `Intl`/`Date` suffice), lodash, prebuilt UI kits (MUI/Bootstrap/Ant — conflict with the non-generic UI requirement), Redux/Zustand (no cross-cutting state yet — the Phase 2 stopwatch's state lives entirely in one hook), runtime CSS-in-JS, an animation library (the Phase 2 sweep ring and button micro-interactions are plain CSS/SVG).

## Persistence

Nothing was persisted before Phase 3. The countdown timer's selected completion sound is stored via `window.localStorage` (key `igniwatch-countdown-sound`, value one of the `CompletionSoundId`s — `"alarm"`, `"bell"`, `"chime"`, `"digital"`, `"gentle"`, `"none"`) from `src/hooks/use-completion-sound.ts` — no dedicated `lib/storage` module yet, since this is the first and only thing being persisted and a full wrapper module would be speculative for one value. Reads/writes are wrapped in `try`/`catch` and fall back to the in-memory default (`"alarm"`) if storage is unavailable (private browsing, disabled storage, quota) — the preference just won't survive a reload in that case, which is an acceptable degradation, not an error.

The key originally stored a boolean-ish `"on"`/`"off"` value (the Phase 3 completion tone's initial simple on/off toggle, before the multi-sound picker existed). `resolveStoredSoundPreference` (`src/lib/audio/completion-sounds.ts`, unit tested) migrates that transparently — `"on"` becomes the new default sound, `"off"` becomes `"none"`, anything else unrecognized also falls back to the default — so an existing user's stored value is never left in a broken/invalid state.

A second, separately-named key, `igniwatch-countdown-ring-duration`, stores how long the alarm repeats (`"once"` / `"10s"` / `"30s"` / `"until-stopped"`), defaulting to `"30s"`. Same graceful-degradation approach: wrapped in try/catch, falls back to the default if storage is unavailable, and `resolveStoredRingDuration` (unit tested) falls back to the default for any value it doesn't recognize rather than leaving an invalid state in place.

The configured duration is *not* persisted — each visit starts from the same default (5 minutes); revisit if that's shown to be worth the added state. Introduce `lib/storage` as a real module once a third thing needs persisting, per the dependency/structure policy above.

**Pomodoro (Phase 4):** two additional keys, following the same graceful-degradation approach (try/catch, safe fallback on missing/invalid data). `igniwatch-pomodoro-autostart` stores `"on"`/`"off"` (default `"off"`, matching the approved manual-transitions-by-default decision); `resolveStoredAutoStart` treats anything other than the literal `"on"` as off. `igniwatch-pomodoro-plan` stores the selected preset and plan as JSON (`{ presetId, plan }`) — the app's first JSON-shaped, rather than single-string, persisted value; `resolveStoredPlan` parses it defensively and falls back to the Classic preset on any parse failure or malformed/incomplete shape, so a corrupted value can never leave the app in a broken configuring state. Sound choice and Ring duration continue to use their existing Phase 3 keys, shared as-is. Active session state (current phase, status, remaining time) is deliberately never persisted — each visit starts from `configuring`, consistent with the countdown's configured-duration policy above.

**World Clock (`src/lib/storage/`, Phase 5):** the small `lib/storage` module flagged as deferred-until-needed above is now introduced — `safeGetItem`/`safeSetItem`/`safeRemoveItem`, the same try/catch-wrapped, SSR-safe, graceful-degradation shape every other tool already applies inline, extracted here because the World Clock's saved-location list is genuinely more complex than any single flat preference string and is worth a shared, independently tested primitive. It deliberately carries no JSON/domain knowledge of its own — parsing and safe fallback for malformed data stays with the domain type, exactly like `resolveStoredPlan` above, via `resolveStoredLocations` and `resolveStoredHourFormat` in `lib/timezone`. **Existing tools (Stopwatch, Countdown, Pomodoro) are deliberately not retrofitted to use this module** — nothing about their current inline approach is broken. `use-world-clock.ts` now writes both keys on every change via a `useEffect`, matching Pomodoro's persistence pattern: `igniwatch-world-clock-locations` (a JSON array of saved locations, capped at 12, first-occurrence-wins de-duplication by directory city, per `resolveStoredLocations`) and `igniwatch-world-clock-hour-format` (`"12"`/`"24"`, defaulting to the browser/OS locale's own preference via `resolveDefaultHourFormat`). Reading the initial value distinguishes "nothing has ever been stored" (`raw === null` — seed the example locations) from "a value is stored" (respected exactly, including a deliberately empty list) via `resolveInitialLocations`, added specifically for this — see `saved-location.ts`. The user's detected Local time zone is never persisted under any key, by design — see `resolve-local-timezone.ts`.

**Time Zone Converter (Phase 5):** two new keys, same `lib/storage`/graceful-degradation approach — `igniwatch-converter-source` (`{kind:"local"}` or `{kind:"city",cityId}`, via `resolveStoredSource`/`serializeSource`; a stale `cityId` the directory no longer contains falls back to Local, same as a malformed value) and `igniwatch-converter-targets` (a JSON array capped at `MAX_CONVERTER_TARGETS`, via `resolveStoredTargets`/`resolveInitialTargets` — the same first-visit-vs-intentionally-empty distinction World Clock's `resolveInitialLocations` established). The 12/24-hour preference deliberately reuses World Clock's *existing* `igniwatch-world-clock-hour-format` key rather than a third one — one sitewide preference, read independently by each tool's own hook, not a shared hook or shared state. The arbitrary date/time being converted, and which candidate was chosen for an ambiguous result, are both deliberately never persisted — a stale date, time, or ambiguity choice from a previous visit would be actively misleading, not a convenience.

## Hosting/deployment

Deliberately not decided yet, and not committed to Vercel specifically. The application avoids Vercel-only APIs so it stays deployable to any Node-capable host or container; this is revisited in its own phase once real hosting/traffic requirements exist.
