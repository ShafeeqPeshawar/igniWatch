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

## Future phases

When accounts, payments, cloud synchronization, or shared/synced timers are introduced (see [ROADMAP.md](ROADMAP.md) Phase 10+ and [MONETIZATION.md](MONETIZATION.md)), each must be designed securely at that time: proper authentication, authorization, transport security, and data-handling review appropriate to what's being built. None of that design work is done speculatively now — this document is updated when that phase actually begins.
