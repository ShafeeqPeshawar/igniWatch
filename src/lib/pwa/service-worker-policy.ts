// Phase 9C/9D — the unit-tested specification `public/sw.js` implements.
// A Service Worker script runs outside Next's module graph (served as a
// raw static file from `public/`, never bundled or type-checked), so it
// cannot import this module directly — `public/sw.js` is a small,
// deliberately hand-kept-in-sync plain-JS mirror of everything below:
// the constants, the classification logic, the two Phase 9C caching-
// strategy functions, and (Phase 9D) the genuine-visit route-caching
// logic — each dependency-injected here (a `CacheLike`/`Fetcher` pair,
// not the real global `caches`/`fetch`) so they're directly testable
// with plain fakes in this repo's DOM-free Vitest environment, mirroring
// `alarm-session.ts`'s/`ambient-player.ts`'s own injected-dependency
// pattern. This file exists so the actual policy decisions are written
// once, type-checked, and testable, rather than only ever existing
// inside an untyped, untestable `.js` file — see
// `service-worker-policy.test.ts` before changing either file.

export const SHELL_CACHE_NAME = "igniwatch-shell-v1";
export const AMBIENT_CACHE_NAME = "igniwatch-ambient-v1";

export const CURRENT_CACHE_NAMES: readonly string[] = [SHELL_CACHE_NAME, AMBIENT_CACHE_NAME];

/**
 * Installed into `SHELL_CACHE_NAME` at Service Worker install time —
 * deliberately small and limited to assets with a fixed, predictable URL.
 * Never the hashed `/_next/static/...` build output (no stable filename
 * this list could safely hardcode across deploys) and never any tool
 * route beyond `/` itself — every other route becomes available offline
 * the moment it has actually been visited once, via the same
 * network-first navigation strategy `public/sw.js` applies at runtime, so
 * this list doesn't need to track which tool routes exist today or in
 * the future.
 */
export const SHELL_PRECACHE_PATHS: readonly string[] = [
  "/",
  "/manifest.webmanifest",
  "/favicon.ico",
  "/apple-icon.png",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
];

/** The frozen Phase 9A decision: cache on first use, never precached at install time. */
export const AMBIENT_AUDIO_PATHS: readonly string[] = [
  "/audio/ambient/rain.mp3",
  "/audio/ambient/wind.mp3",
  "/audio/ambient/breeze.mp3",
];

export function isAmbientAudioPath(pathname: string): boolean {
  return AMBIENT_AUDIO_PATHS.includes(pathname);
}

/** Same-origin static assets eligible for opportunistic runtime cache-first handling — the precached shell paths themselves, plus Next's own hashed build output (cached only once actually fetched by a visited page, never enumerated up front). */
export function isShellStaticAssetPath(pathname: string): boolean {
  return SHELL_PRECACHE_PATHS.includes(pathname) || pathname.startsWith("/_next/static/");
}

export type RequestClass = "shell-navigation" | "shell-static" | "ambient-audio" | "ignore";

export type ClassifiableRequest = {
  method: string;
  sameOrigin: boolean;
  pathname: string;
  isNavigation: boolean;
};

/**
 * The single source of truth for which requests the Service Worker may
 * touch at all. Everything else (non-GET, cross-origin, or any
 * same-origin path not explicitly recognized) resolves to `"ignore"` —
 * `public/sw.js` never calls `respondWith()` for that class, so the
 * browser's own normal network behavior applies exactly as if no Service
 * Worker existed.
 */
export function classifyRequest(request: ClassifiableRequest): RequestClass {
  if (request.method !== "GET" || !request.sameOrigin) return "ignore";
  if (isAmbientAudioPath(request.pathname)) return "ambient-audio";
  if (request.isNavigation) return "shell-navigation";
  if (isShellStaticAssetPath(request.pathname)) return "shell-static";
  return "ignore";
}

/** Activate-time cleanup: only ever removes this app's own, now-obsolete cache versions (an `igniwatch-`-prefixed name not in `CURRENT_CACHE_NAMES`) — never a cache name it doesn't recognize as its own. */
export function isObsoleteIgniwatchCache(cacheName: string): boolean {
  return cacheName.startsWith("igniwatch-") && !CURRENT_CACHE_NAMES.includes(cacheName);
}

/**
 * Phase 9D — the explicit, deliberately small allow-list of core tool
 * routes eligible for genuine-visit offline caching (see
 * `cacheRouteOnVisit` below). Alarms/Reminders and Ambient Sounds are
 * excluded on purpose — Ambient already has its own, separate,
 * previously-approved cache-on-first-use story (the three MP3 paths
 * above), and Alarm/Reminder ringing has its own well-documented,
 * unrelated "the tab must be open" limitation that this mechanism does
 * not change. Broadening this list is a product decision, not something
 * this file should do unilaterally.
 */
export const CORE_TOOL_ROUTE_PATHS: readonly string[] = [
  "/stopwatch",
  "/countdown-timer",
  "/pomodoro-timer",
  "/world-clock",
  "/time-zone-converter",
];

export function isCoreToolRoutePath(pathname: string): boolean {
  return CORE_TOOL_ROUTE_PATHS.includes(pathname);
}

export const ROUTE_VISITED_MESSAGE_TYPE = "igniwatch-route-visited";

export type RouteVisitedMessage = {
  type: typeof ROUTE_VISITED_MESSAGE_TYPE;
  pathname: string;
};

/**
 * Validates an incoming `message` event's `data` is a genuine,
 * well-formed route-visited report before anything downstream trusts
 * it — never assumes the shape, since any page script (not just
 * `route-visit-reporter.tsx`) could in principle post a message to this
 * Service Worker.
 */
export function isRouteVisitedMessage(data: unknown): data is RouteVisitedMessage {
  if (typeof data !== "object" || data === null) return false;
  const candidate = data as { type?: unknown; pathname?: unknown };
  return candidate.type === ROUTE_VISITED_MESSAGE_TYPE && typeof candidate.pathname === "string";
}

/**
 * The exact shape of `Cache` this module depends on — deliberately a
 * small structural subset (not the full `Cache` interface), dependency-
 * injected so the two strategy functions below are testable with a plain
 * fake in this repo's DOM-free Vitest environment, mirroring
 * `alarm-session.ts`'s/`ambient-player.ts`'s own injected-dependency
 * pattern exactly. `match`'s second parameter accepts `ignoreVary` only —
 * the one option these strategies ever need.
 */
export type CacheLike = {
  match(request: Request, options?: { ignoreVary?: boolean }): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
};

export type Fetcher = (request: Request) => Promise<Response>;

/**
 * Every `cache.match()` call below passes `{ ignoreVary: true }`
 * deliberately, and only here — never anywhere else in the app, since
 * this is the only place a hand-rolled Cache API lookup exists at all.
 * Next.js page responses (and potentially other same-origin responses)
 * carry a `Vary` header (`rsc`, `next-router-state-tree`,
 * `next-router-prefetch`, `next-router-segment-prefetch`,
 * `Accept-Encoding` — confirmed via direct inspection of this project's
 * own production server). `Cache.match()`'s default Vary-aware matching
 * compares those header values between the original cached request and
 * the new lookup request, and can legitimately report "no match" for a
 * URL that is genuinely sitting in the cache, simply because the
 * install-time precache fetch and a later real navigation request don't
 * carry identical values for one of those fields (observed in practice:
 * install-time precache of `/`, followed by a real offline navigation to
 * `/`, failed to retrieve the cached entry). This Service Worker only
 * ever stores one representation per URL — it is never trying to cache
 * multiple Vary-negotiated variants of the same page — so ignoring Vary
 * entirely and matching purely by URL is the architecturally correct
 * choice here, not a workaround.
 */
const MATCH_OPTIONS = { ignoreVary: true } as const;

/**
 * Ambient audio and shell-static assets (icons, manifest, Next's own
 * hashed `/_next/static/...` output): serve from cache if present,
 * otherwise fetch from the network and store a copy of a successful
 * response for next time. If there is no cached entry *and* the network
 * fetch itself fails (offline, first-ever request for this resource),
 * this resolves to `Response.error()` rather than leaving the returned
 * promise as an unhandled rejection — a controlled, clean failure, not a
 * fabricated fallback response and not unrelated cached content.
 */
export async function cacheFirstThenStore(request: Request, cache: CacheLike, fetchImpl: Fetcher): Promise<Response> {
  const cached = await cache.match(request, MATCH_OPTIONS);
  if (cached) return cached;

  try {
    const response = await fetchImpl(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return Response.error();
  }
}

/**
 * Navigations: always prefer a fresh network response (and refresh the
 * cached copy on success) so a previously-cached page never masks a real
 * deploy; only fall back to the cached response for this exact URL if
 * the network request itself fails (offline). Falls back to
 * `Response.error()` if there is no cached entry either (a route never
 * visited while online) — an intentionally unhelpful but clean result,
 * never a fabricated offline page and never unrelated cached content.
 */
export async function networkFirstThenCache(request: Request, cache: CacheLike, fetchImpl: Fetcher): Promise<Response> {
  try {
    const response = await fetchImpl(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, MATCH_OPTIONS);
    return cached ?? Response.error();
  }
}

/**
 * Phase 9D — the fix for a genuine gap Phase 9D's own human validation
 * found: Next.js App Router's default in-app `<Link>` navigation issues
 * an RSC-payload fetch (`mode` other than `"navigate"`), not a top-level
 * document request, so `networkFirstThenCache` above never gets a
 * chance to cache the page's full HTML for a route reached that way —
 * only a hard reload or direct URL entry did. `route-visit-reporter.tsx`
 * reports a route the moment it has genuinely rendered (`usePathname()`
 * only ever fires for an actually-mounted route — a merely-prefetched
 * link never renders its destination, so prefetching can never trigger
 * this, by construction, with no RSC-header inspection needed anywhere
 * in this file or `public/sw.js`). This function performs the resulting
 * fetch-and-cache: a plain `Request` the caller already constructed with
 * no RSC headers and no `_rsc` query parameter (so the response can
 * never be anything other than full HTML, never an RSC payload),
 * restricted to `CORE_TOOL_ROUTE_PATHS`, skipped entirely if already
 * cached, and guarded by `inFlightPathnames` (a Service-Worker-lifetime-
 * only `Set`, never persisted) so repeated/concurrent visit reports for
 * the same pathname never trigger more than one fetch at a time.
 * Best-effort throughout: a failed fetch is never retried or surfaced,
 * matching `ambient-player.ts`'s own swallowed-failure precedent.
 */
export async function cacheRouteOnVisit(
  request: Request,
  cache: CacheLike,
  fetchImpl: Fetcher,
  inFlightPathnames: Set<string>,
): Promise<void> {
  const pathname = new URL(request.url).pathname;
  if (!isCoreToolRoutePath(pathname)) return;
  if (inFlightPathnames.has(pathname)) return;

  // Added synchronously, before the first `await` below — JS runs an
  // async function to its first `await` in one synchronous step, so a
  // second concurrent call's own `.has()` check (also synchronous, up to
  // its own first `await`) is guaranteed to see this entry already
  // present, closing the race a `.has()`-then-later-`.add()` ordering
  // would otherwise leave open between two calls neither has yielded
  // control from yet.
  inFlightPathnames.add(pathname);
  try {
    const cached = await cache.match(request, MATCH_OPTIONS);
    if (cached) return;

    const response = await fetchImpl(request);
    if (response.ok) await cache.put(request, response.clone());
  } catch {
    // Best-effort — no cache write, no retry, no surfaced error.
  } finally {
    inFlightPathnames.delete(pathname);
  }
}
