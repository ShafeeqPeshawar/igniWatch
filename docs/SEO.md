# SEO Strategy

SEO is a first-class architectural requirement, not an afterthought layered on at the end. The long-term objective is to compete strongly in organic search for individual tools and use cases.

## Target keywords (illustrative, not exhaustive)

stopwatch, online stopwatch, digital stopwatch, analog stopwatch, countdown timer, online timer, break timer, focus timer, Pomodoro timer, classroom timer, presentation timer, meeting timer, world clock, time zone converter, online clock, analog clock, digital clock, online alarm clock, online alarm, browser alarm.

This list will grow as tools are added; it is not the complete keyword strategy and should not be treated as a ceiling.

## URL structure

Each significant tool has its own crawlable, indexable, human-readable URL, for example:

```
/stopwatch
/countdown-timer
/pomodoro-timer
/world-clock
/time-zone-converter
/alarms
/classroom-timer
/presentation-timer
/meeting-timer
```

Each of these pages provides genuine, functional tooling plus useful, human-focused content — not a thin wrapper whose only purpose is to rank. `/focus-timer` was deliberately *not* created alongside `/pomodoro-timer` in Phase 4: it would target essentially the same search intent and the same tool with no genuinely distinct content, which is exactly the "duplicated thin pages" practice rejected below. If a real product distinction ever justifies a separate focus-timer experience, it gets its own route then — not speculatively now.

## Explicitly rejected practices

- Keyword stuffing
- Doorway pages
- Hidden SEO content
- Duplicated thin pages
- Any manipulative SEO technique

## Technical requirements

- Unique `<title>` and meta description per page
- Canonical URLs
- Semantic HTML with an appropriate heading structure (one `h1` per page, logical nesting)
- Internal linking between related tools
- `sitemap.xml` generated via Next.js's `sitemap.ts`
- `robots.txt` via Next.js's `robots.ts`
- Structured data only where genuinely appropriate to the content (e.g. a real FAQ section using `FAQPage`, a tool page using `WebApplication`/`SoftwareApplication` schema) — never added speculatively or to content that doesn't exist on the page
- Open Graph and Twitter/social metadata per page
- Excellent Core Web Vitals and mobile performance (see [PERFORMANCE.md](PERFORMANCE.md) — this is treated as an SEO requirement, not only a UX one)
- Minimal unnecessary JavaScript; fast initial render
- Accessibility (see [ACCESSIBILITY.md](ACCESSIBILITY.md) — also a ranking-relevant signal, not only a compliance one)

## Phase 1 status

Implemented: title template (`%s · igniWatch`), default description, Open Graph and Twitter metadata, `metadataBase`, `robots.ts`, `sitemap.ts`, semantic landmark structure (`header`/`nav`/`main`/`footer`), single `h1` on the homepage. `siteConfig.url` in `src/lib/site-config.ts` is a placeholder (`https://igniwatch.example`) pending a real domain/hosting decision — it must be updated before production deployment, since it feeds `metadataBase`, Open Graph URLs, and the sitemap.

## Phase 2 status: `/stopwatch`

The first real tool page, per the URL structure above. Implemented:

- Page-specific title ("Online Stopwatch · igniWatch"), meta description, canonical URL (`alternates.canonical: "/stopwatch"`), and Open Graph/Twitter metadata targeting the same natural phrasing — "online stopwatch", "digital stopwatch", "lap timing" — without stuffing (each term appears once, in a place it would naturally appear).
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, below the homepage's 1/`weekly`).
- Single `h1`, the plain product label ("Stopwatch" — see "Visible label vs. SEO phrasing" in [UI-UX.md](UI-UX.md)), styled small/modest so the time display remains the dominant visual element. The "online stopwatch" phrasing lives in metadata and body copy instead, not the on-page label.
- One `h2` below the tool (`StopwatchSeoContent`, refined in the Phase 2 refinement pass): a short "Free Online Stopwatch" intro paragraph, two brief feature pairs (Easy controls, Lap timing) as a `<dl>`, and a one-line "Useful for" list. The original version had five full `h2` sections; it was cut substantially because more visible text is not the same thing as better SEO for a page whose actual search intent is "use a stopwatch," not "read about one" — see "Restrained supporting content" in [UI-UX.md](UI-UX.md).
- One internal link. Originally pointed to `/#preview` on the homepage (no other real tool existed yet); updated in Phase 3 to point to `/countdown-timer` now that it genuinely exists, per the "no fake links to unfinished tools" rule — the link target changes as real routes appear, it doesn't get invented ahead of them.
- No structured data added — there's no genuine FAQ or app-listing content on the page yet that would justify `FAQPage`/`WebApplication` schema; revisit if that content is added later.
- No duplicate/competing routes (`/online-stopwatch`, `/digital-stopwatch`, etc.) were created — those terms are addressed through the page's own content instead, per the URL structure rule above.

## Phase 3 status: `/countdown-timer`

Same treatment as `/stopwatch`:

- Page-specific title ("Countdown Timer · igniWatch"), meta description, canonical URL (`alternates.canonical: "/countdown-timer"`), Open Graph/Twitter metadata — natural phrasing ("online countdown timer", "countdown timer", "custom duration") without stuffing.
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, same tier as `/stopwatch`).
- Single `h1`, the plain product label ("Countdown Timer"), styled small/modest — same "visible label ≠ SEO phrasing" split as the stopwatch, applied from the start rather than needing a refinement pass to get there.
- One `h2` below the tool (`CountdownSeoContent`), built to the same restrained shape the stopwatch's content was refined into: a short "Free Online Countdown Timer" intro, two brief `<dt>/<dd>` pairs (Presets or precise, Focus view), a one-line "Useful for" list.
- **Reciprocal internal linking, now that both tools are real**: `/countdown-timer`'s supporting content links to `/stopwatch` ("Need to time something instead of counting down?"), and `/stopwatch`'s links to `/countdown-timer` (see above) — genuine, mutually relevant tools linking to each other, not a link farm.
- Navigation updated: the header/mobile nav's "Timers" entry now points to `/countdown-timer` and lost its "Soon" badge; the homepage's "Timers" preview card is now a real link too, mirroring how the "Stopwatch" card was wired up in Phase 2.
- No structured data, no duplicate/competing routes (`/online-timer`, `/5-minute-timer`, etc.) — same rationale as the stopwatch.

## Phase 4 status: `/pomodoro-timer`

Same treatment as `/stopwatch` and `/countdown-timer`:

- Page-specific title, meta description, canonical URL (`alternates.canonical: "/pomodoro-timer"`), Open Graph/Twitter metadata — natural phrasing ("Pomodoro timer", "focus and break cycles", "Classic and Deep Work presets") without stuffing.
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, same tier as `/stopwatch` and `/countdown-timer`).
- Single `h1`, the plain product label ("Pomodoro Timer") — same "visible label ≠ SEO phrasing" split as the other two tools.
- Restrained supporting content (`PomodoroSeoContent`), built to the same short shape from the start: a brief intro, two `<dt>/<dd>` pairs, a one-line "Useful for" list — not expanded further during the later UI/UX refinement pass, per the explicit instruction that visual refinement is not an invitation to add keyword-heavy text.
- **Reciprocal internal linking**: `/stopwatch`'s and `/countdown-timer`'s supporting content each gained one link to `/pomodoro-timer`; `/pomodoro-timer`'s content links back to both.
- Navigation updated: the header/mobile nav's "Focus" placeholder (`available: false`) became a real "Pomodoro" link; the homepage's feature-preview "Focus Mode" card became a real "Pomodoro" card linking to the route.
- No structured data, no duplicate/competing routes — see "no `/focus-timer`" above.

## Phase 5 status: `/world-clock`

Same treatment as the other three tools:

- Page-specific title ("World Clock · igniWatch"), meta description, canonical URL (`alternates.canonical: "/world-clock"`), Open Graph/Twitter metadata — natural phrasing ("current local time," "multiple cities and time zones") without stuffing.
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, same tier as the other three tools).
- Single `h1`, the plain product label ("World Clock") — same "visible label ≠ SEO phrasing" split as every other tool.
- Restrained supporting content (`WorldClockSeoContent`), the same short shape from the start: a brief intro, two `<dt>/<dd>` pairs, a one-line "Useful for" list.
- **Reciprocal internal linking**: `/stopwatch`'s, `/countdown-timer`'s, and `/pomodoro-timer`'s supporting content each gained one link to `/world-clock`; `/world-clock`'s content links back to all three.
- Navigation updated: the header/mobile nav's "World Clock" placeholder (`available: false`) became a real link; the homepage's feature-preview "World Clock" card became a real link too. With all four `primaryNav` entries now real routes, the "disabled nav item with a Soon badge" rendering branch in `SiteHeader`/`MobileNav` was removed as genuinely dead code (confirmed by TypeScript's own narrowing, not a stylistic call) — see [ARCHITECTURE.md](ARCHITECTURE.md).
- No structured data, no city-specific doorway routes (`/current-time-in-tokyo`, `/time-in-london`, etc.) — see the URL-structure note above.

## Phase 5 status: `/time-zone-converter`

Same treatment as the other four tools:

- Page-specific title ("Time Zone Converter · igniWatch"), meta description, canonical URL (`alternates.canonical: "/time-zone-converter"`), Open Graph/Twitter metadata — natural phrasing ("convert a date and time," "daylight-saving-time handling") without stuffing.
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, same tier as the other four tools).
- Single `h1`, the plain product label ("Time Zone Converter") — same "visible label ≠ SEO phrasing" split as every other tool.
- Restrained supporting content (`ConverterSeoContent`), the same short shape from the start: a brief intro, two `<dt>/<dd>` pairs, a one-line "Useful for" list.
- **Reciprocal internal linking**: `/world-clock`'s, `/stopwatch`'s, `/countdown-timer`'s, and `/pomodoro-timer`'s supporting content each gained a link to `/time-zone-converter`; the converter's content links back to World Clock.
- **No primary-navigation item this phase** — a deliberate product decision, not an SEO gap: the route is fully indexable and linked from the sitemap, the homepage feature grid, and every other tool's supporting content regardless of whether it sits in the header. See [ROADMAP.md](ROADMAP.md).
- No structured data, no city-pair doorway routes (`/london-to-new-york-time` etc.) — never considered, per the explicit instruction against mass-generating them.

Later tool pages arrive with their respective feature phases, per the "no thin pages" rule above.

## Phase 6C status: `/stopwatch`'s Analog mode

No SEO changes were needed or made. `/stopwatch` remains the single canonical route — no `/analog-stopwatch`, no `/stopwatch/analog`, no analog-specific sitemap entry or supporting content — since Digital/Analog is a client-side display preference, not a distinct page or search intent, exactly matching the "no thin duplicate route" precedent `/focus-timer` already established. The existing metadata and `StopwatchSeoContent` copy ("a precise online stopwatch...") were reviewed and needed no wording update, since neither ever claimed to be digital-only.

## Phase 7C1 status: `/alarms` (Alarm management UI — COMPLETE, human-approved)

Same treatment as the other tools, with one deliberate difference — the route is not yet claiming its own finished-feature status:

- Page-specific title ("Alarms · igniWatch"), meta description, canonical URL (`alternates.canonical: "/alarms"`), Open Graph/Twitter metadata targeting natural phrasing ("online alarm clock," "browser alarm") without stuffing.
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, same tier as every other tool route).
- Single `h1`, the plain product label ("Alarms") — same "visible label ≠ SEO phrasing" split as every other tool.
- Restrained supporting content (`AlarmsSeoContent`), the same short shape from the start: a brief intro, two `<dt>/<dd>` pairs, a one-line "Useful for" list, reciprocal links to Stopwatch/Countdown/Pomodoro.
- Added to the homepage `FeaturePreview` tool grid — the same Time Zone Converter precedent, no `primaryNav` item.
- `/alarms` is the already-approved unified future home for both Alarms and Reminders (Phase 7A) — this sub-phase populates it with Alarm-only content; no `/reminders` route was created. (Superseded — see "Phase 7F status" below: the copy gap this note anticipated was closed, keeping the same no-`/reminders` decision.)
- No structured data, no keyword-stuffed variants of "alarm clock."

## Phase 7F status: `/alarms` SEO content now covers both Alarms and Reminders (COMPLETE)

Phase 7E (7E.1–7E.7) shipped the full Reminders feature onto `/alarms`, but its SEO metadata and supporting content remained Alarm-only — a real, accurate gap flagged by the Phase 7F audit and closed in this round, content/metadata only, with no behavioral or routing change. `src/app/alarms/page.tsx`'s title/meta description (now "Alarms & Reminders" / mentioning both once/daily/weekday/custom recurring alarms and quick one-time reminders) and `AlarmsSeoContent`'s copy (heading, intro, two new `<dt>/<dd>` pairs describing Reminder scheduling-by-date/duration and Done/Overdue handling, and an expanded "Useful for" line) now accurately describe both capabilities, strictly limited to what's actually implemented — no Snooze, no Reminder history, no recurring-Reminder creation UI, no guaranteed browser-closed delivery, no native mobile push, no cloud sync/accounts, none of which are mentioned. `/alarms` remains the single canonical route for both — **no `/reminders` route exists or is planned**; the in-app `h1` ("Alarms," `alarms-app.tsx`) and the existing Alarms/Reminders section headers inside the app itself were deliberately left unchanged, since this round is public-facing metadata/content only, not an app-shell redesign.

## Phase 8A status: `/ambient-sounds` (route shell — COMPLETE, foundation only)

Same treatment as every other tool route, with the same "don't claim more than is implemented" discipline Phase 7C1 established for `/alarms`:

- Page-specific title ("Ambient Sounds"), meta description, canonical URL (`alternates.canonical: "/ambient-sounds"`), Open Graph/Twitter metadata — natural phrasing, no keyword stuffing.
- Added to `sitemap.ts` (priority 0.9, `changeFrequency: "monthly"`, same tier as every other tool route).
- Single `h1`, the plain product label ("Ambient Sounds") — same "visible label ≠ SEO phrasing" split as every other tool.
- `AmbientSoundsSeoContent` described the catalogue (Rain/Wind/Breeze) and the intended experience honestly as something igniWatch was *building*, not a finished player, while no audio asset or functional playback existed — matching the explicit instruction not to advertise a capability that round didn't implement.
- Added to the homepage `FeaturePreview` tool grid — the same precedent already established for World Clock/Time Zone Converter/Alarms, no `primaryNav` item.

**Phase 8B update:** now that three local recorded loops are wired and the player is functionally live, the "building" framing above is stale — `AmbientSoundsSeoContent`'s copy was updated to describe the feature as available ("igniWatch offers a small library of calming ambient sounds...") rather than upcoming, still strictly limited to what's implemented (three sounds, volume, mute — no claim of persistence, more sounds, or cross-tool integration). The page's `<title>`/meta description needed no change — they were already written in timeless, capability-neutral phrasing that was aspirational in Phase 8A and is now simply accurate.
- No structured data, no keyword-stuffed variants of "ambient sounds"/"white noise."

## SEO pass: `/countdown-timer` and the homepage

- `/countdown-timer`: the title is now "Online Countdown Timer" (matching "Online Stopwatch"). The description now mentions live sharing by link or QR code, which is a real feature. The canonical URL is unchanged (`/countdown-timer`), and the visible `h1` is still the plain label "Countdown Timer". The timer and its controls stay at the top. Below them, the supporting content gained a short worked example (an `h3` and four steps): a trainer starts a 15-minute break, shares it by link or QR code, and learners follow the same countdown on their phones. "Class and training breaks" was added to "Useful for".
- Homepage: it now has its own title ("igniWatch · Online Stopwatch, Countdown Timer & World Clock"), a description naming all seven tools, and a canonical `/`. The outdated "Coming soon" / "What's coming" copy is replaced. The hero eyebrow now reads "Free online time tools", and its button "Explore the tools" jumps to `#tools`. The grid is headed "Seven tools, ready to use" and presents every tool as available, each card linking to its page.
- `robots.txt` disallows `/api/` and `/owner`. Live-share pages (`/live/...`) are deliberately not disallowed: they send `noindex, nofollow`, and crawlers must be able to fetch them to see it. They are also never listed in the sitemap. `sitemap.xml` lists the homepage and the seven tool pages only.

## Rendering approach

Tool pages are statically generated by default (see [ARCHITECTURE.md](ARCHITECTURE.md)), so crawlers receive complete, meaningful HTML on first response without relying on client-side rendering.

## Future

- Google Search Console integration
- Analytics integration

Neither is implemented until the relevant phase; noted here so the architecture doesn't foreclose them.
