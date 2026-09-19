# Performance

Performance is critical to both user experience and SEO (see [SEO.md](SEO.md)). Clock updates, animations, timers, and audio must not cause unnecessary application-wide re-renders or progressively degrade performance during long-running sessions.

## Timer accuracy

Timer and stopwatch accuracy must never depend solely on counting render or interval ticks. The timing engine (`lib/timing`, see [ARCHITECTURE.md](ARCHITECTURE.md)) computes elapsed/remaining time from wall-clock timestamps and recalculates on `visibilitychange` to correct for background throttling. This is what keeps a timer correct even when the tab has been backgrounded or the device has throttled `setInterval`.

**As implemented for the stopwatch (Phase 2):** `useStopwatch` (`src/hooks/use-stopwatch.ts`) reads its ticking value through `useSyncExternalStore`, backed by one shared clock store per page (not one per stopwatch instance) that runs a single `requestAnimationFrame` loop only while at least one consumer is actually running, and stops it — no lingering interval — the moment nothing is subscribed. `getElapsedMs(state, now)` is a pure function of that snapshot; the display never accumulates drift from repeated `+=` operations, because it's never doing repeated addition in the first place — every read recomputes from the absolute start timestamp. Full rationale for why this shape (rather than a plain `Date.now()` call in the render body) is in [ARCHITECTURE.md](ARCHITECTURE.md) under Timing engine principles.

## Rendering isolation

The ticking widget is an isolated Client Component. Its state updates must not re-render the static page shell, navigation, or unrelated sections of the page. This is enforced by component boundaries, not by ad-hoc memoization sprinkled after the fact.

The stopwatch confirms this in practice: `StopwatchApp` and its ticking subtree live entirely under `/stopwatch`'s Client Component boundary, while `SiteHeader`/`SiteFooter` (rendered once in the root layout, outside that boundary) and `StopwatchSeoContent` (a separate Server Component, statically rendered) never re-render as the display ticks. The lap list only re-renders on the (infrequent) event of a lap being recorded, not on every tick, because it reads `laps` from the hook's return value rather than subscribing to the clock store itself.

## General practices

- Lazy loading and code splitting for anything not needed on initial render (e.g. secondary tool variants, settings panels)
- Optimized assets (images, audio files) — no unoptimized media shipped to production
- Long-running timer stability — a timer left running for hours must not leak memory or drift
- Mobile performance treated as a primary target, not a secondary check

## Core Web Vitals

Core Web Vitals (LCP, INP, CLS) are treated as hard targets for every tool page, not aspirational. Concretely, this means: minimal blocking JavaScript on first load, self-hosted fonts with no layout shift, and no client-side data fetching required to render the primary content of a tool page.

## Verification

Performance claims are not accepted without measurement (e.g. Lighthouse/PageSpeed Insights, or profiling for runtime timer stability) once there is a running application to measure, per the engineering rule in CLAUDE.md against claiming unverified success.
