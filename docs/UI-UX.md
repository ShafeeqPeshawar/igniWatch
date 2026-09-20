# UI / UX

UI/UX is a first-class product requirement, established starting in Phase 1 — not deferred until later phases. Phase 1 must produce a coherent visual identity and design token system before any tool widget is built. Advanced watch faces and extensive visual customisation remain later phases (see [FEATURES.md](FEATURES.md), Phase 6), but the foundational system below does not.

## Design philosophy

igniWatch must read as premium, distinctive, modern, and highly professional. It must not look like a student project, a generic Bootstrap site, an admin dashboard, a collection of unrelated widgets, or a generic AI-generated application.

The clock/timer is normally the visual focus of a tool page. Common actions — Start, Pause, Resume, Reset — must be immediately understandable without explanation. Advanced functionality is revealed through progressive disclosure rather than crowding the primary interface. Professional does not mean complicated.

igniWatch's visual identity should read as an expression of **precision, time, watches/clocks, focus, calmness, professionalism, and premium craftsmanship**. Every major screen should be judged against those associations, not only against whether it correctly uses the token system — a screen can be technically correct and still drift toward a generic SaaS-website look if that judgment is skipped. Guard against that drift deliberately as more of the product gets built, rather than assuming consistent token usage alone will prevent it.

## Foundational system vs. finished visual quality

The token system, primitives, and shell described below (built in Phase 1) are a **technical/design-system foundation, not the final visual-quality target for igniWatch.** They establish the vocabulary — colour, type, spacing, elevation, motion — that later screens are built from. They are not, by themselves, evidence that a later screen is finished. The actual tool experiences (Stopwatch, Timer, Clock, and the rest) are expected to go considerably further, per "Timepieces are hero product elements" below.

## Foundational system (implemented in Phase 1)

All tokens live in `src/app/globals.css`, defined once per theme (`:root` for light, `.dark` for dark) and exposed to Tailwind through `@theme inline`, so utility classes resolve to igniWatch's identity rather than Tailwind's defaults.

- **Typography** — Geist (sans) for UI text, self-hosted via `next/font/google`. Geist Mono is reserved as the `font-display` token for future ticking numerals specifically because a monospace face keeps digit width constant as numbers change, preventing layout shift once real timers exist — not used for body text.
- **Colour system** — "ember on warm neutral": a warm off-white/near-black neutral pair (`background`, `surface`, `surface-raised`, `foreground`, `foreground-muted`, `border`) plus one brand accent expressed as two tokens — `accent` (vivid, for icons/large text/decorative use, ≥3:1) and `accent-solid` (deeper, for button backgrounds and small interactive text, ≥4.5:1 with white text) — because a single accent value can't satisfy both use cases at once. Full values and both themes are in `src/app/globals.css`.
- **Spacing system** — Tailwind's default 4px-based scale, applied consistently rather than reinvented; the discipline is in using it uniformly, not in a custom scale.
- **Design tokens** — colour, radius, shadow, and display font sizes are defined once in `src/app/globals.css` and consumed through Tailwind utilities (`bg-background`, `text-foreground`, `bg-accent-solid`, `rounded-lg`, `shadow-md`, `text-display-lg`, ...), never as raw hex/px values in components.
- **Surfaces** — `background` (page), `surface` (cards), `surface-raised` (elevated/overlay), each paired with a matching shadow token; dark theme leans on surface tone steps for elevation rather than heavier shadows.
- **Buttons & controls** — one `Button` primitive (`src/components/ui/button.tsx`) with primary/secondary/ghost variants, reused everywhere rather than styled ad hoc per screen.
- **Icon strategy** — lucide-react throughout, no emoji as interface icons. Custom igniWatch iconography/graphics can be introduced later for stronger product identity without changing this strategy for general UI icons.
- **Responsive design principles** — mobile-first layout; the header collapses to a hamburger-triggered panel below `md`, the hero/feature grid reflow rather than shrink, and all interactive targets are sized for touch.
- **Light/dark themes** — toggled via a `.dark` class on `<html>`, persisted to `localStorage`, with a small blocking inline script (`ThemeScript`) that applies the stored/system preference before hydration to avoid a flash of the wrong theme. Every token above is defined for both.
- **Motion principles** — Tailwind's default duration/easing scale (roughly 150ms for micro-interactions like hover/focus states), applied consistently; nothing decorative.
- **Reduced-motion behaviour** — a global `prefers-reduced-motion: reduce` rule in `globals.css` collapses all transition/animation durations to near-zero, so this is enforced platform-wide rather than per component.
- **Accessibility standards** — see [ACCESSIBILITY.md](ACCESSIBILITY.md); the Phase 1 shell was built against that baseline (semantic landmarks, visible focus ring token, disabled-state nav items correctly marked `aria-disabled`, decorative SVG marked `aria-hidden`).

## Deferred to later phases

- Multiple stopwatch/clock watch faces (digital variants, analog faces) — Phase 6.
- Extensive theme/accent customisation beyond the core light/dark system — Phase 6.
- Movable, resizable, and lockable widget chrome — Phase 6.

These build on top of the Phase 1 token system; they do not require redesigning it.

## Timepieces are hero product elements

Clock, stopwatch, and timer displays are not incidental UI — they are the product. When building one, it must receive exceptional visual attention: excellent typography, precise spacing, strong hierarchy, beautifully designed controls, refined progress indicators, polished analog faces, high-quality digital displays, purposeful (not decorative) use of the accent colour, subtle depth, tasteful animation/micro-interactions, and an excellent appearance in both light and dark themes. This is expected to look considerably more crafted than the Phase 1 homepage preview.

Visual polish must never come at the cost of usability. A control that looks more refined but is harder to operate, read, or hit accurately (touch target, contrast, keyboard access) is a regression, not an improvement — see [ACCESSIBILITY.md](ACCESSIBILITY.md).

### Reference implementation: the Stopwatch (Phase 2, refined)

`/stopwatch` (`src/components/stopwatch/`) is the first screen built to this bar and sets the reusable pattern for every future timepiece (countdown timer, clocks):

- **Hero digit display** (`StopwatchDisplay`) — large tabular-numeral digits in `font-display`/`text-display-*`, with a thin chronograph-style sweep ring traced behind them showing the current position within the minute (0-60s), as a nod to a mechanical stopwatch's sub-dial. It's driven by the same real elapsed-time value as the digits, not an independent decorative loop, so it stays meaningful (and isn't disabled) under `prefers-reduced-motion`, unlike a purely cosmetic animation would be.
  - **Ring/digit composition** (refined): the ring box is sized as `aspect-square` + `width: fit-content`, wrapping the digits with padding rather than being a fixed pixel box guessed per breakpoint. Because a square derives *both* dimensions from the text's width, and the digits are much wider than they are tall, this gives generous vertical headroom around the text by construction — the ring can't drift into overlapping the digits again as text/font/locale details change, without needing hand-tuned per-breakpoint sizes. `width: fit-content` also inherently clamps to the available container width, so it can never overflow its parent even at the largest text-size/padding combination. The earlier version picked ring and text sizes independently per breakpoint, which is what produced the reported overlap on mobile — this was a real bug in the geometry, not a matter of taste, and is why it's described as "fixed" rather than "restyled."
  - Default (embedded) size tops out at `text-display-md`; the larger `text-display-lg`/`text-display-xl` tiers are reserved for focus view, whose container isn't width-constrained the way the embedded page is — using them in the embedded layout was part of what caused the container to fight the ring's natural size.
- **Primary/secondary control hierarchy** — one large pill button carries the primary action (Start → Pause → Resume, swapping icon and label with state); Lap and Reset are smaller, `disabled` (not hidden) whenever invalid. All three now sit inside one bordered capsule (`bg-surface`, `border-border`) rather than as three independently-spaced buttons, so they read as a single instrument cluster. All three share the same `active:scale-95` press feedback.
- **Discoverable-not-cluttering shortcuts** — a native `<details>/<summary>` disclosure ("Keyboard shortcuts"), collapsed by default, fully accessible with zero JavaScript.
- **Focus view** — a dedicated distraction-free mode (`useFocusView`), not the full future Focus Mode feature: real Fullscreen API where available, falling back to an in-page fixed overlay where it isn't (notably iOS Safari). Both the digit display and the control capsule get a larger `size="focus"` variant, so the composition reads as "a large, commanding timepiece" rather than "a small stopwatch floating in empty space." See [ACCESSIBILITY.md](ACCESSIBILITY.md) for the keyboard-focus behavior of this mode.
- **Visible label vs. SEO phrasing** — the on-page instrument label is the plain product name ("Stopwatch"), not a keyword phrase; "online stopwatch" / "digital stopwatch" live in `<title>`/meta description and natural body copy instead. Visible UI copy and SEO-target phrasing are deliberately different jobs — don't conflate them on future tool pages either.
- **Tool-first mobile layout** — the page puts the working tool first; SEO/explanatory content follows underneath in a separate, deliberately short section, never above the tool (see "Mobile-first tool pages" and "Restrained SEO content" below).

### Reference implementation: the Countdown Timer (Phase 3)

`/countdown-timer` (`src/components/countdown/`) reuses the Stopwatch's proven techniques where the underlying problem is genuinely the same, and deliberately diverges where the tool's meaning differs:

- **Reused as-is**: the `aspect-square` + `width: fit-content` ring geometry; the three-button capsule control layout; the `useFocusView` hook, completely unchanged (it was already generic); the discrete-announcement pattern; the "visible label ≠ SEO phrasing" split (the on-page label is the plain "Countdown Timer", not a keyword phrase). See [ARCHITECTURE.md](ARCHITECTURE.md) for exactly what was reused vs. rebuilt, and why.
- **Deliberately different — the progress ring**: the stopwatch's ring repeats every 60 seconds (a chronograph sub-dial); the countdown's ring drains *once*, linearly, across the whole configured duration — full at the start, empty exactly at completion. Same construction technique, different math, because a countdown has a real finish line and a stopwatch doesn't. This is the concrete answer to "related to the Stopwatch's visual language, but not a mechanical copy."
- **Deliberately different — the control set**: Restart and Reset (not Lap and Reset) flank the primary button. Both require pausing first, mirroring the stopwatch's "deliberate and safe" reset rule, but the two differ in what they do: Restart jumps straight back into running from the full duration; Reset stops and returns to configuring. They're exposed as separate actions only because the distinction stays obvious from the icon (RefreshCw vs. RotateCcw) and label pair, not as a general "expose every possible action" precedent.
- **New pattern — the "configuring" hero**: before a countdown starts, there is no ring/digit display to be the hero — instead, `DurationPresets` (quick-fill pills) and `DurationEditor` (three large tabular-numeral fields, styled like the eventual display rather than a plain HTML form) take that role. The presets and the editor share one underlying duration value, so there's never a question of which is "authoritative." Once started, this entire block is replaced by `CountdownDisplay` — not shrunk, not hidden-but-present — which is a stronger reading of "configuration controls should visually recede" than partial de-emphasis would give.
- **New pattern — stable format across a run**: `formatCountdownTime` decides `H:MM:SS` vs. `MM:SS` once, from the *configured* duration, not per-tick from the current remaining value. A stopwatch only rarely crosses the one-hour mark; any countdown set for over an hour *routinely* crosses back under it during a normal run, so leaving the format decision to auto-detect-from-current-value (the stopwatch's approach) would reintroduce a real, frequent layout-shift bug rather than the stopwatch's rare edge case. Decide the format once, from the total.
- **New pattern — subtle urgency**: in the final 10 seconds, the ring's accent stroke gets Tailwind's built-in `animate-pulse` (a slow opacity pulse, not a color flash or scale change) — nothing else changes. `animate-pulse` is neutralized by the existing global `prefers-reduced-motion` rule automatically, so this needed no extra reduced-motion handling. Deliberately not applied to the digits themselves, and deliberately not a flashing or color-based cue on its own (the ring's fill level already communicates progress independent of this).

### Reference implementation: the Pomodoro Timer (Phase 4)

`/pomodoro-timer` (`src/components/pomodoro/`) reuses the Countdown's ring/digit geometry, control-capsule pattern, and `useFocusView` unchanged, and adds the patterns a multi-phase, multi-status session actually needs:

- **A fifth, genuinely distinct state — awaiting-start.** When a phase finishes and Auto-start is off, the screen never looks like the next phase is already running: a small `CheckCircle2` + "Focus complete" / "Break complete" line (restrained — no celebratory animation) sits above the phase/session info, the ring is static and full but drawn in the neutral border colour rather than the accent, and the primary/secondary controls read "Start Break" / "Skip" rather than generic labels. This was refined once already after initial review: the awaiting-start digits were originally muted to match the ring, but that combination read as merely disabled rather than "loaded and ready," so the digits were changed to full contrast, leaving the ring colour and copy to carry the "not running" signal on their own.
- **Phase name and session progress as separate hierarchy levels, not one combined line.** An initial pass rendered `SHORT BREAK · SESSION 1 OF 4` as one compact string; review found this too visually compressed to parse the current phase at a glance. The refined `SessionProgress` puts the phase name (`FOCUS` / `SHORT BREAK` / `LONG BREAK`) alone on its own bold line, with "Session X of 4" and the progress-dot row beneath it as clearly secondary detail — deliberately not enlarged into a hero-sized heading, per "keep the phase heading modest."
- **Preset selectors show their pattern, not just a name.** `Classic` and `Deep Work` display a small secondary line (`25 / 5 min`) beneath the preset name so a first-time user understands the basic focus/break rhythm without reading the supporting SEO content — deliberately limited to focus/short-break minutes (not all three durations) to keep the selector a compact pill, not a card; the long-break value remains available in the supporting content below.
- **A truthful, restrained completion summary.** The completed state's `CheckCircle2` + "Session complete" mirrors the awaiting-start check visually but at slightly higher emphasis, paired with a one-line summary computed from genuinely completed focus sessions only (see [ARCHITECTURE.md](ARCHITECTURE.md) — skipped focus periods are never credited) — not a statistics panel, and not inflated by skipped work.

### Reference implementation: the World Clock (Phase 5)

`/world-clock` (`src/components/world-clock/`) is a genuinely different shape from the other three tools — several simultaneous displays rather than one hero timer — and deliberately does not force the ring/capsule vocabulary onto a problem it doesn't fit:

- **An elegant divided list, not a card grid.** Saved locations render as one `<ul>` with Tailwind's `divide-y` between rows, not individually bordered/shadowed cards — directly applying "Avoid generic UI drift" below rather than defaulting to a card per location the way an admin dashboard would. Identity (city, country) sits on one side of the row, time/date/offset information on the other, so the eye reads down one column at a time rather than scanning boxes.
- **A truthful Local hero, not a guessed city.** The browser only ever exposes an IANA *zone* ("Europe/London"), which covers a whole region, not a confirmed city — labelling it "London" would be a claim the app cannot actually back up. `humanizeTimeZoneLabel` renders the zone itself, readably ("Europe / London"), under a plain "Local Time" heading — honest before decorative, per the same discipline "Visible label vs. SEO phrasing" already established elsewhere.
- **Two precision tiers by design, not oversight.** The Local hero shows hours/minutes/seconds; saved-location rows deliberately show only hours/minutes — a calmer, secondary tier, reinforcing that Local is the one precise reading and everything else is reference information (see also docs/PERFORMANCE.md for why this also reduces render work).
- **"Today" has no badge; Yesterday/Tomorrow do, quietly.** A row's date only grows a small bordered pill when the calendar-date relationship is genuinely not "today" — the normal case stays visually silent rather than every row carrying a permanent, mostly-redundant status chip.
- **Add City is a real dialog, not a cramped dropdown.** Centered on desktop, effectively a large sheet at mobile widths purely through responsive Tailwind classes (no separate mobile component) — search results show each city's current local time as a compact disambiguator (distinguishing same-named cities in different countries) without turning the row into a second information-dense block.
- **Edit mode keeps the default view calm.** Move-up/move-down/remove controls are hidden until Edit is explicitly toggled, rather than permanently visible destructive icons sitting beside every clock — the same "progressive disclosure over crowding the primary interface" principle already governing every other tool's secondary controls.

**Visual refinement pass (Phase 5B3):** an initial implementation pass shipped functionally correct but visually under-designed — a lesson worth recording rather than just fixing silently:

- **`text-display-lg`/`text-display-xl` are reserved for focus view across this app** (see the Stopwatch reference implementation above) — a tool's normal, embedded page display caps at `text-display-sm`/`text-display-md`. The Local hero's first pass used `text-display-md`/`text-display-lg`, the *focus-view* pairing, even though the World Clock has no focus view at all — that mismatch, not a vague "make it feel more premium" problem, was the concrete, fixable cause of the hero reading as "oversized digits floating in whitespace." Any future tool without its own focus/fullscreen mode should use the `sm`/`md` pairing for its normal display, full stop, regardless of how much empty space seems available.
- **A Local hero and a saved-location row are two different clock scales, not the same clock at two sizes** — the hero uses the display font tier above; rows use a plain `text-2xl`/`text-3xl`, deliberately a different scale, not a smaller step of the same display tier, so a row reads as "a genuine secondary clock" rather than "the hero, shrunk."
- **Time-difference wording is presentation, kept separate from the number.** `formatDifferenceLabel` in `lib/timezone/timezone-format.ts` renders the tested numeric minutes value (from `getDifferenceFromReferenceMinutes`, unchanged) as "5h ahead" / "5h 30m behind" / "Same time" — changing this from an earlier "+5h"/"-5h" shorthand was a pure wording change to that one function, with its existing tests updated to match, never a change to any offset/DST calculation.
- **A shared control primitive's className overrides only reliably scale *up*, not down.** `components/ui/Button`'s base classes (`h-11`/`px-5`/`rounded-md`) and a smaller override both target the same CSS properties; Tailwind orders same-property utilities in its generated stylesheet by scale value, not by where they appear in a component's `className` string, so a larger override (as `PomodoroControls` already relies on) wins the cascade, but a smaller one silently loses to the base class — confirmed by inspecting the actual compiled CSS, not assumed. The Add City trigger needed a genuinely smaller, more refined size than `Button`'s default, so it's a self-contained native `<button>` with the same `bg-accent-solid`/`hover:bg-accent-solid-hover` tokens inlined, not a `Button` with a shrinking override. Reach for this same escape hatch — not a smaller override — anywhere a control genuinely needs to be smaller than `Button`'s base size.

## Commercial quality bar

Before considering a major tool screen finished, ask: **"Would this visual experience feel credible beside a professionally designed commercial time/productivity application?"** Meeting the functional requirements alone does not satisfy this bar — it's a separate check, applied deliberately, not an automatic byproduct of correct token usage.

## Mobile-first tool pages

On tool pages (`/stopwatch`, `/countdown-timer`, and similar), mobile users must reach the actual functional tool immediately — not after a marketing section or lengthy intro. SEO-oriented explanatory content can follow the tool further down the page where appropriate (see [SEO.md](SEO.md)), but never precede it on small screens.

`/stopwatch` and `/countdown-timer` both follow this exactly: the tool (`StopwatchApp` / `CountdownApp`) renders first in `page.tsx`, the SEO content renders after it. There is no hero/marketing section on tool pages at all — that pattern is specific to the homepage.

### Restrained supporting content

The supporting content below a tool is not a place to demonstrate SEO effort through volume. More visible text does not mean better SEO, and a long article-like block underneath the tool makes the page feel like it transitions from "premium instrument" to "content marketing page" partway down — a jarring shift in register. `StopwatchSeoContent` (refined) is a short intro paragraph plus two brief `<dt>/<dd>` pairs and a one-line "Useful for" list — not the five full `h2` sections the first version had. `CountdownSeoContent` was built to this same restrained shape from the start, not refined into it after the fact. If a future tool page's supporting content is starting to look like a blog post, that's a sign to cut it, not to add a "read more."

## Avoid generic UI drift

Don't default to a card as the container for every section — use cards only where they provide genuine grouping or interactive affordance. A page where every section is a bordered card in a grid reads as a generic SaaS dashboard, which is explicitly what igniWatch must not look like.

## Whitespace with intent

Generous whitespace supports the calm, premium feel and should be used deliberately. It becomes a defect rather than restraint when it makes clearly related content feel disconnected — whitespace should group and clarify, not just separate.

## Brand identity

The current header wordmark (styled text reading "igniWatch") is an acceptable temporary foundation, not the finished brand identity. A dedicated logo/wordmark is planned for later, once the core tool experiences (Stopwatch, Timer, Clock) establish the visual language a mark should express.

## Homepage status

The Phase 1 homepage (hero, decorative watch-face preview, feature-category cards) is a **temporary foundation built to validate the design-token system**, not the final marketing site. It is expected to receive a dedicated brand/marketing redesign after the core tools are built and have established igniWatch's final visual language — redesigning the homepage before that would mean designing it against a visual language that doesn't exist yet.

## Working principle

Before implementing any major screen, confirm it is expressible using the existing design tokens and component primitives. A one-off style on a single page is a signal the token system is missing something — fix the system, not the page.
