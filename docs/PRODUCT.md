# Product Vision

igniWatch is a professional web-based time, productivity, and focus platform. This document is the long-term product scope. It is not a build order — see [ROADMAP.md](ROADMAP.md) for what is being built when. Not all features listed here will exist after Phase 1; they represent the direction the product is heading.

## Stopwatch

- Digital and analog stopwatch
- Start, pause, resume, reset
- Lap recording and lap history
- Multiple stopwatch designs/watch faces
- Resizable and movable/floating stopwatch (within the page — see [ARCHITECTURE.md](ARCHITECTURE.md) for the "always-on-top" browser limitation)
- Lock position and size
- Full-screen stopwatch
- Smooth, optional animations

## Timers

- Countdown timer with custom durations and presets
- Break timer, focus timer, Pomodoro timer
- Classroom timer, presentation timer, meeting timer, speaker timer
- Exam/study timer
- Multiple-stage timers
- Audio/visual completion alerts

## Focus / presentation experience

- Optional blur/dim of the rest of the interface while a timer is active
- Distraction-free focus mode
- Full-screen mode
- Timer remains the visual focus
- Lock controls/position to prevent accidental interaction
- Presentation-friendly modes

## Clocks & world time

- Digital and analog clocks, multiple designs
- World clocks: search/select countries, regions, cities, and time zones
- Saved favourite locations
- Multiple locations displayed simultaneously
- Local date/time display per location
- Time zone comparison, including working/start/end time comparison between selected locations

## Reminders & alarms

- Reminders and alarms
- Browser notifications where supported, with appropriate fallbacks where browser restrictions apply (see [ARCHITECTURE.md](ARCHITECTURE.md) for platform limitations)

## Sounds

- Optional ambient sounds during focus/break sessions (rain, wind, breeze, and similar)
- Volume control and mute
- Audio is never forced on the user

## Customisation

- Light mode and dark mode
- Multiple professional colour themes, with custom accent colours where appropriate
- Multiple clock/watch faces, digital and analog styles
- Animation preferences, with reduced-motion support
- Preferences persisted locally (see [SECURITY.md](SECURITY.md) for the limits of local persistence)

## Future differentiators

- Shareable timers, synchronized timers, QR-code access to shared timers
- Embeddable clocks/timers
- Session statistics
- Advanced productivity features
- PWA/offline support

## Commercial direction

The core igniWatch tools are free. The architecture must not block future monetisation, but none of the following are implemented until their own phase (see [MONETIZATION.md](MONETIZATION.md)):

- Tasteful advertising
- igniWatch Pro / ad-free experience
- Premium themes and watch faces
- Advanced presets and statistics
- Cloud synchronization
- Education/Trainer edition, Business/Meeting edition
- Premium embeds, shareable/synchronized timers

## What igniWatch must not look or feel like

- A student project
- A generic Bootstrap site
- An admin dashboard
- A collection of unrelated widgets
- A generic AI-generated application

The clock/timer is normally the visual focus of any tool page. Common actions (Start, Pause, Resume, Reset) must be immediately understandable. Advanced functionality uses progressive disclosure rather than crowding the main interface. See [UI-UX.md](UI-UX.md) for how this is enforced.
