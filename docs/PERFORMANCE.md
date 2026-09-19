# Performance

Performance is critical to both user experience and SEO (see [SEO.md](SEO.md)). Clock updates, animations, timers, and audio must not cause unnecessary application-wide re-renders or progressively degrade performance during long-running sessions.

## Timer accuracy

Timer and stopwatch accuracy must never depend solely on counting render or interval ticks. The timing engine (`lib/timing`, see [ARCHITECTURE.md](ARCHITECTURE.md)) computes elapsed/remaining time from wall-clock timestamps and recalculates on `visibilitychange` to correct for background throttling. This is what keeps a timer correct even when the tab has been backgrounded or the device has throttled `setInterval`.

**As implemented for the stopwatch (Phase 2) and countdown timer (Phase 3):** `useStopwatch` and `useCountdown` both read their ticking value through `useSyncExternalStore`, backed by **one shared clock store for the whole page** (`src/lib/timing/clock-store.ts` — extracted from the stopwatch's original inline version when the countdown needed the identical mechanism) that runs a single `requestAnimationFrame` loop only while at least one consumer anywhere is actually running, and stops it — no lingering interval — the moment nothing is subscribed. If both a stopwatch and a countdown were ever running on the same page simultaneously, they'd share that one loop rather than each running their own. `getElapsedMs`/`getRemainingMs` are pure functions of that snapshot; neither display ever accumulates drift from repeated `+=`/`-=` operations, because neither is doing repeated addition/subtraction in the first place — every read recomputes from an absolute timestamp (start time, or deadline). Full rationale for why this shape (rather than a plain `Date.now()` call in the render body) is in [ARCHITECTURE.md](ARCHITECTURE.md) under Timing engine principles.

The countdown adds one thing the stopwatch never needed: detecting, on its own, that its deadline has passed and transitioning to `completed`. That check (`tickCountdown`) runs during render as a cheap comparison against the already-synced `now` — it does not add a second timer, listener, or interval of any kind.

**Pomodoro (Phase 4)** reads its ticking value through the same shared clock store as the stopwatch and countdown — no dedicated store, no separate `requestAnimationFrame` loop. Its own render-time check, `tickPomodoro`, extends the countdown's single-boundary check into a bounded chain: when the user's Auto-start preference is on, it resolves every phase boundary the already-synced `now` has actually passed in one pure pass (each boundary computed from the previous one plus that phase's exact duration, never re-derived from `now`), so a tab backgrounded across several phases settles correctly in a single render-time correction rather than needing several ticks to "catch up." When Auto-start is off, it resolves only the one phase that was actually running, exactly like the countdown's single transition. Either way, this adds no additional timer, listener, or interval beyond the one shared clock store.

## Rendering isolation

The ticking widget is an isolated Client Component. Its state updates must not re-render the static page shell, navigation, or unrelated sections of the page. This is enforced by component boundaries, not by ad-hoc memoization sprinkled after the fact.

The stopwatch and countdown timer both confirm this in practice: `StopwatchApp`/`CountdownApp` and their ticking subtrees live entirely under each route's own Client Component boundary, while `SiteHeader`/`SiteFooter` (rendered once in the root layout, outside that boundary) and each tool's SEO content (a separate Server Component, statically rendered) never re-render as the display ticks. The stopwatch's lap list and the countdown's duration editor/presets each only re-render on their own infrequent events (a lap recorded; a preset tapped or a field edited), not on every tick, because neither subscribes to the clock store itself — they read the relevant value from their tool's hook return value.

## Browser limitations

**Audio autoplay (countdown completion sound, Phase 3):** browsers require an `AudioContext` to be created or resumed following a genuine user gesture before it can produce any sound — `useCompletionSound`'s `primeAudio()` does this. It's called defensively from every click handler that might need audio: the Start button, and every control inside the sound-selection popover (opening it, selecting a sound, previewing one, choosing a ring duration). Once a page has received any gesture, browsers permit audio triggered later in that same page session — even minutes later, when a countdown actually completes — without requiring the triggering event itself to be a gesture; autoplay permission is keyed off the page having ever been interacted with, not off temporal proximity to the specific sound. This is why the completion sound can play at an arbitrary, gesture-disconnected moment (whenever the countdown happens to finish) without violating autoplay policy, and why *previewing* a sound from the popover works immediately (the click that opens/uses the popover is itself a fresh gesture).

**Repeating alarm and backgrounded tabs:** the repeating alarm (`src/lib/audio/alarm-session.ts`) uses ordinary `setTimeout` to schedule each repetition, which browsers throttle (delay, and space out further apart) while a tab is backgrounded — same as any other JavaScript timer. This is a real, honest limitation, not one this feature attempts to bypass: no service worker, no push notification, nothing that would keep audio firing on schedule while the tab is fully backgrounded or the device is asleep. What's still guaranteed regardless: the underlying countdown completion itself is always correct immediately upon returning to the tab (unaffected by whether the tab was backgrounded, per the deadline/timestamp architecture above), and the ring-duration cutoff (`shouldPlayAgain` in `alarm-schedule.ts`) is measured against real elapsed wall-clock time, not a count of repetitions — so a "10 sec" alarm backgrounded for most of its window will simply have played fewer times when its 10 real seconds are up, rather than the window silently extending to make room for the throttled repetitions. "Until stopped" is the one mode unaffected by this distinction, since it has no time limit to measure against — it keeps attempting to repeat for as long as the tab remains open, subject to the same background throttling on each individual repetition's timing.

## General practices

- Lazy loading and code splitting for anything not needed on initial render (e.g. secondary tool variants, settings panels)
- Optimized assets (images, audio files) — no unoptimized media shipped to production
- Long-running timer stability — a timer left running for hours must not leak memory or drift
- Mobile performance treated as a primary target, not a secondary check

## Core Web Vitals

Core Web Vitals (LCP, INP, CLS) are treated as hard targets for every tool page, not aspirational. Concretely, this means: minimal blocking JavaScript on first load, self-hosted fonts with no layout shift, and no client-side data fetching required to render the primary content of a tool page.

## Verification

Performance claims are not accepted without measurement (e.g. Lighthouse/PageSpeed Insights, or profiling for runtime timer stability) once there is a running application to measure, per the engineering rule in CLAUDE.md against claiming unverified success.
