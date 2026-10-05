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

## Alarms & Reminders — browser notification permission (`/alarms`, Phase 7)

Alarm and Reminder data — including Alarm labels and required Reminder messages — stays in `localStorage` only; nothing is ever transmitted, since there is no server to send it to. The per-item `notify` preference is likewise local-only, for either kind. **`Notification.permission` itself is never persisted by igniWatch** — it is read fresh, directly from the browser, every time it's needed (`src/lib/notifications/notification-capability.ts`), exactly like the World Clock's own `resolveLocalTimeZone` "never cache a browser-owned value" discipline above; the browser remains the sole authority over its own permission state. Permission is requested only from an explicit, per-item user gesture (the notify toggle's on-transition, in either the Alarm or the Reminder form) — never on page load, route visit, Add/Edit-dialog open, Save, or automatically because an occurrence becomes due. No Service Worker, no Push subscription, and no external notification provider exist or are planned; a granted permission only lets igniWatch's own already-open page display a notification while its JS is running, granting no background-wake capability — closing the tab/browser stops notifications entirely, and a permission granted in one open tab does not coordinate with another open tab (an accepted, documented limitation, not a security gap). A granted notification's content — an Alarm's own label, or a Reminder's own required message (`src/lib/notifications/notification-policy.ts`'s `resolveNotificationContent`, kind-aware since Phase 7E.2/kind-agnostically wired since Phase 7E.5) — is a disclosed, per-item opt-in the user directly controls, not incidental exposure; the notify toggle's own adjacent copy states this before the user enables it, for both Alarm and Reminder forms. Clicking or closing a notification never acknowledges/dismisses/completes the underlying occurrence — only the in-app Dismiss (Alarm) or Done (Reminder) control does, so a notification interaction alone can never silently discard a still-pending item. No analytics or tracking of any kind is introduced by this capability, for either kind.

## Ambient Sounds (`/ambient-sounds`, Phase 8A-8G, COMPLETE and HUMAN APPROVED)

Phase 8A introduces no new security or privacy surface. No audio is requested from, or played via, any remote host — an approved Phase 8 product decision (recorded **local** audio loops only, once added in Phase 8B) that this foundation round already respects by construction: the catalogue's `assetPath` fields are a same-origin `/audio/ambient/...` contract, never an external URL, and no file exists at that path yet. No microphone permission, no notification permission, no analytics, and no new persisted data of any kind — the Phase 8A playback state (`useAmbientSound`) lives in a plain, unpersisted, component-scoped `useState` that resets on navigation. No new dependency was added.

**Phase 8B (`lib/audio/ambient-player.ts`) carries the identical posture forward.** The engine's only I/O is loading a same-origin `<audio src>` against the three local files now present under `public/audio/ambient/` — never a remote URL, never a third-party CDN. No microphone access, no recording, no remote tracking, no new permission of any kind, no new dependency.

**Phase 8C adds one new local-only persisted preference and nothing else.** Selected sound, volume, and mute are stored under a single new `localStorage` key, `igniwatch-ambient-preferences`, via the same `createPersistedJsonPreferenceStore` factory every other structured preference in this app already uses — local-only, no account/server sync, no analytics of any kind on sound/volume/mute choices. Playback status is deliberately never persisted, so nothing about *when* a user plays Ambient sounds is ever written to storage. Ambient now continuing across SPA route navigation is purely an in-memory (module-level) consequence of this being a single-page application — no new cross-tab, cross-device, or cross-session capability was introduced. No microphone, no recording, no remote tracking, no new permission, no new dependency.

**Phase 8D introduces no new storage, permission, or network surface at all.** The Alarm→Ambient interruption bridge reads only `activeDue` (already-existing, in-memory Alarm runtime data) and calls Ambient's own already-existing functions — it persists nothing, reads nothing from storage, and makes no request of any kind. Interruption state remains exactly where Phase 8C already placed the live status: in-memory only, never written to `localStorage`.

**Phase 8E introduces no code, and therefore no new storage, permission, or network surface of any kind.** The coexistence validation confirmed by direct inspection that Reminder's sound (sharing Alarm's existing `alarmSession`) and Countdown/Pomodoro's own completion sounds (each their own pre-existing per-component `AudioContext`) read and write no Ambient-related state, local or otherwise — `igniwatch-ambient-preferences` remains the only Ambient-related persisted key, unchanged.

**Phase 8F (a presentation-only Mute-control icon/alignment refinement) and Phase 8G (the final Phase 8 audit/checkpoint) introduced no code of either's own kind.** Phase 8F changed only `AmbientPlayerControls`' markup (an icon and a CSS layout restructure); Phase 8G changed only documentation. Neither added or could add any new storage, permission, or network surface — re-confirmed by Phase 8G's own fresh audit: `igniwatch-ambient-preferences` (`{soundId, volume, muted}`) remains the only Ambient-related persisted key, no microphone/camera/notification/geolocation permission exists, no Service Worker/Push/analytics/tracking identifier was introduced, and all audio remains same-origin (`/audio/ambient/*.mp3`), never a remote host. **Phase 8 — Ambient Sounds — is now COMPLETE and HUMAN APPROVED in full, with this security/privacy posture unchanged throughout.**

## Future phases

When accounts, payments, cloud synchronization, or shared/synced timers are introduced (see [ROADMAP.md](ROADMAP.md) Phase 10+ and [MONETIZATION.md](MONETIZATION.md)), each must be designed securely at that time: proper authentication, authorization, transport security, and data-handling review appropriate to what's being built. None of that design work is done speculatively now — this document is updated when that phase actually begins.
