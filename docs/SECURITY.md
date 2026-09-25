# Security & Privacy

## Current posture

igniWatch currently has, and will continue to have until a real requirement justifies otherwise:

- No backend
- No database
- No authentication
- No cloud infrastructure

Functionality that doesn't require a server (preferences, favourites, timer presets) is processed and stored locally in the browser rather than sent anywhere. No secrets are exposed in frontend code, and there are none to expose while the architecture has no backend.

## Local storage limitations

Local persistence (localStorage/IndexedDB) is convenient but not guaranteed durable: Safari's Intelligent Tracking Prevention can evict storage for low-engagement sites, and private browsing modes restrict it further. This is treated as a known limitation, not a defect — see [ARCHITECTURE.md](ARCHITECTURE.md) browser-limitations notes. Nothing the user would consider high-value (e.g. paid entitlements, once those exist) should rely solely on local storage without a plan for recovery.

## World Clock (`/world-clock`, Phase 5)

City/time-zone data is a small bundled dataset (`src/lib/timezone/city-directory.ts`) — no external geocoding, timezone, or IP-location API is called, and none is planned. The user's local time zone is read via `Intl.DateTimeFormat().resolvedOptions().timeZone`, a standard, permission-free API already readable by any website — no geolocation permission is requested, and it is never persisted (see [ARCHITECTURE.md](ARCHITECTURE.md)). City search (`searchCities`) runs entirely against the bundled directory in-browser — no network request is made as the user types, so search terms never leave the device. Saved locations and the hour-format preference persist to `localStorage` only, via the same `lib/storage` abstraction and graceful-degradation posture as every other tool's preferences.

## Time Zone Converter (`/time-zone-converter`, Phase 5)

Wall-time resolution (`src/lib/timezone/wall-time.ts`) runs entirely client-side against the browser's own `Intl` implementation — no date/time value the user enters, no chosen source or target city, and no ambiguity/DST choice is ever sent to a backend or third-party service, because there is no server in this architecture to send it to. The same bundled city directory and permission-free `Intl`-based local-zone detection used by World Clock is reused unchanged (no geolocation, no external timezone API). Only the converter's source, its target list, and the shared 12/24-hour preference persist to `localStorage`, via the same `lib/storage` abstraction; the arbitrary date/time being converted and any ambiguity choice are deliberately never persisted.

## Alarms & browser notification permission (`/alarms`, Phase 7)

Alarm data — including labels — stays in `localStorage` only; nothing is ever transmitted, since there is no server to send it to. The per-alarm `notify` preference is likewise local-only. **`Notification.permission` itself is never persisted by igniWatch** — it is read fresh, directly from the browser, every time it's needed (`src/lib/notifications/notification-capability.ts`), exactly like the World Clock's own `resolveLocalTimeZone` "never cache a browser-owned value" discipline above; the browser remains the sole authority over its own permission state. Permission is requested only from an explicit, per-alarm user gesture (the notify toggle's on-transition) — never on page load, route visit, or automatically. No Service Worker, no Push subscription, and no external notification provider exist or are planned for Phase 7D; a granted permission only lets igniWatch's own already-open page display a notification while its JS is running, granting no background-wake capability. A granted notification's content (potentially including the alarm's own label) is a disclosed, per-item opt-in the user directly controls, not incidental exposure — the notify toggle's own adjacent copy states this before the user enables it. No analytics or tracking of any kind is introduced by this capability.

## Future phases

When accounts, payments, cloud synchronization, or shared/synced timers are introduced (see [ROADMAP.md](ROADMAP.md) Phase 10+ and [MONETIZATION.md](MONETIZATION.md)), each must be designed securely at that time: proper authentication, authorization, transport security, and data-handling review appropriate to what's being built. None of that design work is done speculatively now — this document is updated when that phase actually begins.
