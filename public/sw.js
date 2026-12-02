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
  "/offline.html",
];

// Phase 9F — the plain, static (not Next-rendered) branded fallback page
// networkFirstThenCache serves for a navigation that is both offline and
// uncached. Precached at install time above, like every other stable-URL
// shell asset; never served in place of a genuinely cached tool page,
// since networkFirstThenCache only reaches it after its own exact-URL
// cache.match() has already come up empty.
const OFFLINE_FALLBACK_PATH = "/offline.html";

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

// Phase 9F — the message a waiting Service Worker accepts to activate
// itself. The only thing anywhere in this file that ever calls
// self.skipWaiting() — sent exclusively by lib/pwa/service-worker-update.ts's
// controller, itself only ever invoked from an explicit user click on
// UpdateBanner's "Reload"/"Refresh" button. install/activate below call
// skipWaiting() nowhere; activation stays exclusively message-triggered.
const SKIP_WAITING_MESSAGE_TYPE = "igniwatch-skip-waiting";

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

function isSkipWaitingMessage(data) {
  return typeof data === "object" && data !== null && data.type === SKIP_WAITING_MESSAGE_TYPE;
}

function isAmbientAudioPath(pathname) {
  return AMBIENT_AUDIO_PATHS.indexOf(pathname) !== -1;
}

function isShellStaticAssetPath(pathname) {
  return SHELL_PRECACHE_PATHS.indexOf(pathname) !== -1 || pathname.indexOf("/_next/static/") === 0;
}

// Live sharing — live-share pages, every API route and the owner pages
// (sign-in, analytics dashboard) are never stored in, or served from, any
// cache (see service-worker-policy.ts's NEVER_CACHED_PATH_PREFIXES for why).
const NEVER_CACHED_PATH_PREFIXES = ["/live", "/api", "/owner"];

function isNeverCachedPath(pathname) {
  return NEVER_CACHED_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.indexOf(prefix + "/") === 0,
  );
}

function classify(request) {
  if (request.method !== "GET") return "ignore";
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return "ignore";
  // Checked first, so no other rule can ever cache these.
  if (isNeverCachedPath(url.pathname)) return request.mode === "navigate" ? "network-only-navigation" : "ignore";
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
      // Live sharing — remove any live-share/API entries cached before
      // they were excluded. Best-effort: a failure never blocks activation.
      .then(() => caches.open(SHELL_CACHE_NAME).then(purgeNeverCachedEntries).catch(() => 0))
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
//
// Phase 9F — the same listener also accepts a SKIP_WAITING message (see
// SKIP_WAITING_MESSAGE_TYPE above), the only thing that ever calls
// self.skipWaiting() anywhere in this file — sent exclusively from an
// explicit "Reload"/"Refresh" click, never automatically. No further
// identity check is needed (an earlier `self.registration.waiting ===
// self` guard was removed as a genuine bug: self is this script's own
// ServiceWorkerGlobalScope, never the same object as the ServiceWorker
// handle registration.waiting exposes, so that comparison was always
// false and silently prevented skipWaiting() from ever running).
// registration.waiting.postMessage() already only ever reaches the
// specific worker instance that's actually waiting, so receiving this
// message at all is itself sufficient.
self.addEventListener("message", (event) => {
  const data = event.data;

  if (isSkipWaitingMessage(data)) {
    self.skipWaiting();
    return;
  }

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

  if (kind === "network-only-navigation") {
    event.respondWith(networkOnlyWithOfflineFallback(event.request, SHELL_CACHE_NAME));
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

// Phase 9E — recognizes exactly one shape: a Content-Range header of the
// form "bytes <start>-<end>/<total>" where the range IS the entire
// resource (start === 0 && end === total - 1). This is the shape a
// browser's own <audio>/<video> element routinely produces on its very
// first, never-before-cached request — it asks for Range: bytes=0- before
// it knows the resource's length, and the server dutifully answers 206
// even though every byte of the file is actually present (confirmed by
// direct inspection of a real request for this app's own Ambient audio:
// Content-Range: bytes 0-2887679/2887680 for a 2887680-byte file).
// Deliberately conservative: a genuine partial chunk (for example,
// Safari's well-documented small probe range before it commits to a real
// request) or any malformed/ambiguous header (missing, non-numeric, or
// the unsatisfiable-range form "bytes */<total>") returns false, never a
// guess. See service-worker-policy.ts's identical, tested implementation.
function isCompleteContentRange(headerValue) {
  if (!headerValue) return false;
  const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(headerValue.trim());
  if (!match) return false;
  const start = Number(match[1]);
  const end = Number(match[2]);
  const total = Number(match[3]);
  if (total <= 0 || end >= total || start > end) return false;
  return start === 0 && end === total - 1;
}

// Rebuilds a 206 response already known (via isCompleteContentRange) to
// contain the complete resource into a genuine, Cache-Storage-storable
// 200 — the Cache API rejects put()ing a 206 outright (it cannot
// represent a complete resource), which is the root cause of
// igniwatch-ambient-v1 staying empty despite Ambient audio playing
// successfully. Content-Range is meaningless on a full-resource response
// and is dropped; every other header (notably Content-Type and the
// already-correct full-body Content-Length) is preserved unchanged.
// Takes the response's body directly as the new response's body (a plain
// pass-through stream, never buffered or sliced) — the caller passes a
// .clone(), never the original, so the real response handed back to the
// <audio> element is never touched by this.
function reconstructCompleteResponse(response) {
  const headers = new Headers(response.headers);
  headers.delete("content-range");
  return new Response(response.body, { status: 200, statusText: "OK", headers });
}

// Decides what, if anything, should be written to the cache for a given
// network response — null means "don't cache this." A plain response.ok
// (200-299) response that isn't 206 is cached exactly as before
// (unchanged from pre-Phase-9E behavior). A 206 is cached only when
// isCompleteContentRange proves it already contains the entire resource,
// reconstructed via reconstructCompleteResponse; a genuine partial chunk
// or a malformed/ambiguous Content-Range is deliberately left uncached
// rather than guessed at. Every branch clones before reading, so the
// original response this was given is always left fully intact for the
// caller to return.
function toCacheableResponse(response) {
  if (response.status === 206) {
    if (!isCompleteContentRange(response.headers.get("content-range"))) return null;
    return reconstructCompleteResponse(response.clone());
  }
  return response.ok ? response.clone() : null;
}

// Ambient audio (cache on first use) and shell-static assets (icons,
// manifest, and Next's own hashed /_next/static/ output) both use this
// same strategy: serve from cache if present, otherwise fetch from the
// network and store a copy of a successful response for next time (via
// toCacheableResponse, above — Phase 9E's fix for the browser's own
// native Range: bytes=0- first-load request against Ambient's MP3s,
// which previously left igniwatch-ambient-v1 permanently empty). If
// there is no cached entry and the network fetch itself fails (offline,
// first-ever request for this resource), this resolves to
// Response.error() rather than leaving the returned promise as an
// unhandled rejection. A cache.put() failure (whatever its cause) is
// caught and ignored right here — it must never turn a perfectly good
// network response into Response.error() for the caller, which is
// exactly what playback depends on.
function cacheFirstThenStore(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    cache.match(request, MATCH_OPTIONS).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          const cacheable = toCacheableResponse(response);
          if (!cacheable) return response;
          return cache
            .put(request, cacheable)
            .catch(() => {
              // Best-effort — a cache write failure must never affect
              // what's returned to the caller.
            })
            .then(() => response);
        })
        .catch(() => Response.error());
    }),
  );
}

// Navigations: always prefer a fresh network response (and refresh the
// cached copy on success) so a previously-cached page never masks a real
// deploy; only fall back to the cached response for this exact URL if the
// network request itself fails (offline). Phase 9F: if there's no cached
// entry for this exact URL either (a route never visited while online),
// serves the precached, branded OFFLINE_FALLBACK_PATH page instead of
// resolving to Response.error() — only ever reached after the exact-URL
// lookup has already come up empty, so a genuinely cached tool page is
// never shadowed by it. A cache.put() failure is now caught right here
// (previously fire-and-forget and unguarded in this file) — it must
// never prevent a valid network response from reaching the caller,
// mirroring Phase 9E's identical fix in cacheFirstThenStore.
function networkFirstThenCache(request, cacheName) {
  return caches.open(cacheName).then((cache) =>
    fetch(request)
      .then((response) => {
        if (!response.ok) return response;
        return cache
          .put(request, response.clone())
          .catch(() => {
            // Best-effort — a cache write failure must never prevent a
            // valid network response from reaching the caller.
          })
          .then(() => response);
      })
      .catch(() =>
        cache.match(request, MATCH_OPTIONS).then((cached) => {
          if (cached) return cached;
          return cache
            .match(new Request(new URL(OFFLINE_FALLBACK_PATH, request.url)), MATCH_OPTIONS)
            .then((fallback) => fallback || Response.error());
        }),
      ),
  );
}

// Live sharing — navigations to never-cached paths: always the network,
// nothing ever written to the cache. Offline, the precached branded
// fallback page is served — never an exact-URL match, so a live page
// cached before this policy existed is never served.
function networkOnlyWithOfflineFallback(request, cacheName) {
  return fetch(request).catch(() =>
    caches
      .open(cacheName)
      .then((cache) => cache.match(new Request(new URL(OFFLINE_FALLBACK_PATH, request.url)), MATCH_OPTIONS))
      .then((fallback) => fallback || Response.error()),
  );
}

// Live sharing — deletes cached entries for never-cached paths (from
// before they were excluded); every other entry is left untouched.
function purgeNeverCachedEntries(cache) {
  return cache.keys().then((requests) =>
    Promise.all(
      requests
        .filter((request) => isNeverCachedPath(new URL(request.url).pathname))
        .map((request) => cache.delete(request)),
    ).then((results) => results.filter(Boolean).length),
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
