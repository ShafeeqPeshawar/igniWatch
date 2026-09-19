# Architecture

## Status

Phase 1 and Phase 2 (Stopwatch) are complete. Installed: Next.js 16.3.5 (App Router, Turbopack), React 19.2.8, TypeScript 5 (strict), Tailwind CSS v4, ESLint 9 (flat config, `eslint-config-next`), lucide-react, Vitest 5. Package manager is npm; no workspaces/monorepo tooling. Hosting is still undecided — see Hosting below.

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

Actual layout as of Phase 2 (grows over subsequent phases):

```
igniwatch/
  src/
    app/                    # Next.js routes, layout.tsx, globals.css (design tokens), robots.ts, sitemap.ts
      stopwatch/             # /stopwatch route: metadata + page composition only
    components/
      ui/                   # foundational primitives: Button, Container, Card
      theme/                # ThemeProvider, ThemeToggle, ThemeScript (no-flash inline script)
      layout/                # SiteHeader, SiteFooter, MobileNav
      home/                  # Phase 1 shell-only sections: Hero, FeaturePreview, ClockPreview (static, decorative)
      stopwatch/              # /stopwatch UI: StopwatchApp, StopwatchDisplay, StopwatchControls, LapList, ShortcutsHint, SEO content
    hooks/                    # use-stopwatch, use-stopwatch-shortcuts, use-focus-view — the React glue around lib/timing
    lib/
      site-config.ts         # site name, description, nav, canonical URL
      timing/                 # framework-agnostic domain logic + unit tests: stopwatch.ts, format.ts
      # timezone/, storage/ are added with the features that need them, not speculatively
  public/
  docs/
```

`lib/timezone` and `lib/storage` are still intentionally not scaffolded — they're created with the phases that need them (World Clock, and whatever first needs local persistence), per the dependency/structure policy below. `components/widgets/` from the original Phase 1 sketch was renamed to per-tool folders (`components/stopwatch/`, and so on for future tools) once a real tool existed to organize around — a naming detail, not an architectural change.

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

### Explicitly deferred

| Candidate | Would be justified when |
|---|---|
| Radix UI primitives | A composite accessible control (dialog, popover, slider) is actually needed. The Phase 2 stopwatch has none — its controls are plain buttons and a native `<details>` disclosure. |
| class-variance-authority | `components/ui/Button` and `Card` still have variant counts (3 and 2) small enough for a plain lookup object; add this only if that grows unwieldy. |
| React Testing Library / component tests | Still not needed: the Phase 2 refinement pass added a real piece of branching logic (the focus-view Tab-wrap decision) but it was extracted as a plain function (`getFocusWrapTarget` in `use-focus-view.ts`) and unit tested directly — no DOM/component harness required. Keep doing this (pull the decision out of the hook/component as a pure function, test that) before reaching for RTL; only add RTL once something can't reasonably be extracted this way. |
| Playwright | Deferred until there's a real user flow worth automating end-to-end. |
| `next-themes` | Not used. Theme switching (light/dark, persisted, no-flash) was hand-rolled in `src/components/theme` (~60 lines) since the problem was small enough not to justify a dependency. |

Explicitly rejected unless a specific need overrides this later: moment.js (native `Intl`/`Date` suffice), lodash, prebuilt UI kits (MUI/Bootstrap/Ant — conflict with the non-generic UI requirement), Redux/Zustand (no cross-cutting state yet — the Phase 2 stopwatch's state lives entirely in one hook), runtime CSS-in-JS, an animation library (the Phase 2 sweep ring and button micro-interactions are plain CSS/SVG).

## Hosting/deployment

Deliberately not decided yet, and not committed to Vercel specifically. The application avoids Vercel-only APIs so it stays deployable to any Node-capable host or container; this is revisited in its own phase once real hosting/traffic requirements exist.
