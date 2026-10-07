// Phase 9C — igniWatch's single first-party Service Worker.
//
// Hand-written, dependency-free (no Workbox, no next-pwa, no Serwist) —
// served as a static file from public/, so it cannot import
// src/lib/pwa/service-worker-policy.ts directly (a Service Worker runs
// outside Next's bundler/module graph). The constants, classification
// logic, and caching-strategy functions below are a small, deliberately
// hand-kept-in-sync mirror of that TypeScript module, which is the
// tested, authoritative specification for this file's behavior — see its
// own tests (service-worker-policy.test.ts) before changing either file.
//
// Scope: a small application-shell cache (a handful of stable-URL assets
// precached at install time, plus same-origin static assets and
// navigations cached opportunistically as they're actually requested)
// and a separate Ambient-audio cache that stores each sound only after
// it has actually been requested once — the frozen Phase 9A "cache on
// first use" decision, never a blanket precache of all three MP3s.
// Nothing else is touched: no Notification, no Push, no Background Sync,
// no IndexedDB, no application/timer state of any kind. Registration
// happens only in production (see
// src/components/pwa/service-worker-registration.tsx) and only from that
// single root-mounted component.

const SHELL_CACHE_NAME = "igniwatch-shell-v1";
const AMBIENT_CACHE_NAME = "igniwatch-ambient-v1";
const CURRENT_CACHE_NAMES = [SHELL_CACHE_NAME, AMBIENT_CACHE_NAME];

const SHELL_PRECACHE_PATHS = [
  "/",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];

const AMBIENT_AUDIO_PATHS = [
  "/audio/ambient/rain.mp3",
  "/audio/ambient/wind.mp3",
  "/audio/ambient/breeze.mp3",
];

// Phase 9D — the explicit, deliberately small allow-list of core tool
// routes eligible for genuine-visit offline caching (see
// cacheRouteOnVisit below). Alarms/Reminders and Ambient Sounds are
// excluded on purpose, same reasoning as service-worker-policy.ts.
const CORE_TOOL_ROUTE_PATHS = [
  "/stopwatch",
  "/countdown-timer",
  "/pomodoro-timer",
  "/world-clock",
  "/time-zone-converter",
];

const ROUTE_VISITED_MESSAGE_TYPE = "igniwatch-route-visited";

// Service-Worker-lifetime-only — never persisted — so a repeated or
// concurrent visit report for the same pathname never triggers more
// than one fetch at a time.
const inFlightVisitedPathnames = new Set();

function isCoreToolRoutePath(pathname) {
  return CORE_TOOL_ROUTE_PATHS.indexOf(pathname) !== -1;
}

function isRouteVisitedMessage(data) {
  return (
    typeof data === "object" &&
    data !== null &&
    data.type === ROUTE_VISITED_MESSAGE_TYPE &&
    typeof data.pathname === "string"
  );
}

function isAmbientAudioPath(pathname) {
  return AMBIENT_AUDIO_PATHS.indexOf(pathname) !== -1;
}

function isShellStaticAssetPath(pathname) {
  return SHELL_PRECACHE_PATHS.indexOf(pathname) !== -1 || pathname.indexOf("/_next/static/") === 0;
}

function classify(request) {
  if (request.method !== "GET") return "ignore";
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return "ignore";
  if (isAmbientAudioPath(url.pathname)) return "ambient-audio";
  if (request.mode === "navigate") return "shell-navigation";
  if (isShellStaticAssetPath(url.pathname)) return "shell-static";
  return "ignore";
}

// Install: precache only the small, stable-URL shell list above. A
// failed fetch for any one of them fails the whole install (the browser
// will retry) rather than silently activating a half-complete shell.
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(SHELL_CACHE_NAME).then((cache) => cache.addAll(SHELL_PRECACHE_PATHS)));
});

// Activate: remove only this app's own obsolete cache versions (never a
// cache name this Service Worker doesn't recognize as its own), then
// take control of any currently-uncontrolled clients. No skipWaiting()
// call anywhere in this file — deliberately: without it, a new Service
// Worker version only activates once every client controlled by the
// previous version has gone away, so an in-progress Stopwatch/Countdown/
// Pomodoro/Alarm/Ambient session is never interrupted by an update
// taking over mid-session. clients.claim() here is safe regardless,
// since by the time activate runs there are no old-version clients left
// to forcibly take over from.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names
            .filter((name) => name.indexOf("igniwatch-") === 0 && CURRENT_CACHE_NAMES.indexOf(name) === -1)
            .map((name) => caches.delete(name)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

// Phase 9D — a genuine in-app navigation to a core tool route (reached
// via Next.js App Router's own default client-side <Link> transition,
// which never issues a top-level `mode: "navigate"` request the fetch
// handler below would otherwise cache) is reported here by
// route-visit-reporter.tsx the moment that route has actually rendered.
// A merely-prefetched link never renders its destination page, so
// prefetching can never trigger this message, by construction — no
// RSC-header inspection of any kind happens anywhere in this file.
self.addEventListener("message", (event) => {
  const data = event.data;
  if (!isRouteVisitedMessage(data)) return;
  if (!isCoreToolRoutePath(data.pathname)) return;

  const request = new Request(new URL(data.pathname, self.location.origin));
  event.waitUntil(cacheRouteOnVisit(request, SHELL_CACHE_NAME));
});

self.addEventListener("fetch", (event) => {
  const kind = classify(event.request);

  if (kind === "ambient-audio" || kind === "shell-static") {
    event.respondWith(cacheFirstThenStore(event.request, kind === "ambient-audio" ? AMBIENT_CACHE_NAME : SHELL_CACHE_NAME));
    return;
  }

  if (kind === "shell-navigation") {
    event.respondWith(networkFirstThenCache(event.request, SHELL_CACHE_NAME));
    return;
  }

  // "ignore": no respondWith() call at all — the browser handles this
  // request exactly as if no Service Worker existed.
});

// Every cache.match() call below deliberately passes { ignoreVary: true }
// — and only here, nowhere else in this file. Next.js page responses (and
// potentially other same-origin responses) carry a Vary header (rsc,
// next-router-state-tree, next-router-prefetch,
// next-router-segment-prefetch, Accept-Encoding) for its own RSC content
// negotiation; Cache.match()'s default Vary-aware matching compares those
// header values between the original cached request and a later lookup
// request, and can report "no match" for a URL that is genuinely sitting
// in the cache (confirmed in practice: an install-time precache of "/"
// followed by a real offline navigation to "/" failed to retrieve it).
// This Service Worker only ever stores one representation per URL, never
// multiple Vary-negotiated variants of the same page, so ignoring Vary
// and matching purely by URL is the correct strategy here, not a
// workaround. See service-worker-policy.ts's own identical, tested
// implementation of both functions below.
const MATCH_OPTIONS = { ignoreVary: true };

// Ambient audio (cache on first use) and shell-static assets (icons,
// manifest, and Next's own hashed /_next/static/ output) both use this
// same strategy: serve from cache if present, otherwise fetch from the
// network and store a copy of a successful response for next time. If
// there is no cached entry and the network fetch itself fails (offline,
// first-ever request for this resource), this resolves to
// Response.error() rather than leaving the returned promise as an
// unhandled rejection.
function cacheFirstThenStore(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    cache.match(request, MATCH_OPTIONS).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok) cache.put(request, response.clone());
          return response;
        })
        .catch(() => Response.error());
    }),
  );
}

// Navigations: always prefer a fresh network response (and refresh the
// cached copy on success) so a previously-cached page never masks a real
// deploy; only fall back to the cached response for this exact URL if the
// network request itself fails (offline). Falls back to Response.error()
// if there is no cached entry either (a route never visited while
// online).
function networkFirstThenCache(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    fetch(request)
      .then((response) => {
        if (response.ok) cache.put(request, response.clone());
        return response;
      })
      .catch(() => cache.match(request, MATCH_OPTIONS).then((cached) => cached || Response.error())),
  );
}

// Phase 9D — fetches and caches a core tool route's full HTML after a
// genuine in-app visit (see the message listener above). request is
// already a plain Request with no RSC headers and no _rsc query
// parameter, so the response can never be anything other than full
// HTML, never an RSC payload. Restricted to CORE_TOOL_ROUTE_PATHS,
// skipped entirely if already cached, and guarded by
// inFlightVisitedPathnames so repeated/concurrent visit reports for the
// same pathname never trigger more than one fetch at a time.
// Best-effort: a failed fetch is never retried or surfaced.
async function cacheRouteOnVisit(request, cacheName) {
  const pathname = new URL(request.url).pathname;
  if (!isCoreToolRoutePath(pathname)) return;
  if (inFlightVisitedPathnames.has(pathname)) return;

  // Added synchronously, before the first await below - see
  // service-worker-policy.ts's identical cacheRouteOnVisit for why this
  // ordering (not adding only inside the first .then()/await) is what
  // actually closes the race between two concurrent calls.
  inFlightVisitedPathnames.add(pathname);
  try {
    const cache = await caches.open(cacheName);
    const cached = await cache.match(request, MATCH_OPTIONS);
    if (cached) return;

    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
  } catch {
    // Best-effort - no cache write, no retry, no surfaced error.
  } finally {
    inFlightVisitedPathnames.delete(pathname);
  }
}
