# Monetization Direction

The core igniWatch tools are and remain free. This document records the future commercial direction so the architecture doesn't foreclose it — **nothing in this document is implemented now.** No subscriptions, payments, advertising, or related infrastructure exist yet, and none should be added until a phase explicitly scopes them.

## Future levers (not implemented)

- Tasteful advertising
- igniWatch Pro / ad-free tier
- Premium themes and watch faces
- Advanced presets
- Advanced statistics
- Cloud synchronization
- Education/Trainer edition
- Business/Meeting edition
- Premium embeds
- Shareable/synchronized timers

## Architectural non-blockers

While building the free core, avoid decisions that would make the above unnecessarily difficult later. In practice this means:

- Keep user preference storage (`lib/storage`) behind a small abstraction rather than scattering direct `localStorage` calls, so it can later gain a sync backend without a rewrite.
- Keep routing/URL structure (see [SEO.md](SEO.md)) clean enough that premium routes or gated variants could be added without restructuring existing SEO-critical URLs.
- Keep the design token system (see [UI-UX.md](UI-UX.md)) expressive enough to support a premium theme tier later without a redesign of the base system.
- Avoid hardcoding assumptions that would block a future ad placement or premium gating point (e.g. assuming every page layout is identical for all users).

This is a light-touch constraint: it should not add visible complexity or speculative code to the free-tier implementation today. It's a reminder to avoid closing doors, not a license to build monetization scaffolding early.
