import { describe, expect, it, vi } from "vitest";
import {
  AMBIENT_AUDIO_PATHS,
  AMBIENT_CACHE_NAME,
  CORE_TOOL_ROUTE_PATHS,
  CURRENT_CACHE_NAMES,
  ROUTE_VISITED_MESSAGE_TYPE,
  SHELL_CACHE_NAME,
  SHELL_PRECACHE_PATHS,
  cacheFirstThenStore,
  cacheRouteOnVisit,
  classifyRequest,
  isAmbientAudioPath,
  isCoreToolRoutePath,
  isObsoleteIgniwatchCache,
  isRouteVisitedMessage,
  isShellStaticAssetPath,
  networkFirstThenCache,
  type CacheLike,
  type ClassifiableRequest,
} from "./service-worker-policy";

/**
 * A minimal fake deliberately modeling the real Cache API's Vary-aware
 * matching: `match()` without `{ ignoreVary: true }` simulates exactly
 * the production bug (a genuinely-stored entry that a strict lookup
 * still fails to find, because the original request and the lookup
 * request don't carry identical values for whatever the response's own
 * `Vary` header lists) — so these tests prove the fix actually matters,
 * not just that the code compiles.
 */
function createFakeCache(): CacheLike & { entries: Map<string, Response> } {
  const entries = new Map<string, Response>();
  return {
    entries,
    async match(request, options) {
      const stored = entries.get(request.url);
      if (!stored) return undefined;
      return options?.ignoreVary ? stored : undefined;
    },
    async put(request, response) {
      entries.set(request.url, response);
    },
  };
}

function request(overrides: Partial<ClassifiableRequest> = {}): ClassifiableRequest {
  return { method: "GET", sameOrigin: true, pathname: "/stopwatch", isNavigation: true, ...overrides };
}

describe("isAmbientAudioPath", () => {
  it("recognizes all three known Ambient audio paths", () => {
    expect(isAmbientAudioPath("/audio/ambient/rain.mp3")).toBe(true);
    expect(isAmbientAudioPath("/audio/ambient/wind.mp3")).toBe(true);
    expect(isAmbientAudioPath("/audio/ambient/breeze.mp3")).toBe(true);
  });

  it("rejects an unrelated or unknown audio path", () => {
    expect(isAmbientAudioPath("/audio/ambient/ocean.mp3")).toBe(false);
    expect(isAmbientAudioPath("/audio/alarm.mp3")).toBe(false);
    expect(isAmbientAudioPath("/stopwatch")).toBe(false);
  });
});

describe("SHELL_PRECACHE_PATHS", () => {
  it("excludes all three Ambient audio paths — never precached at install time", () => {
    for (const path of AMBIENT_AUDIO_PATHS) {
      expect(SHELL_PRECACHE_PATHS).not.toContain(path);
    }
  });

  it("contains exactly the expected stable-URL shell assets", () => {
    expect(SHELL_PRECACHE_PATHS).toEqual([
      "/",
      "/manifest.webmanifest",
      "/favicon.ico",
      "/apple-icon.png",
      "/icons/icon-192.png",
      "/icons/icon-512.png",
      "/icons/icon-maskable-512.png",
    ]);
  });

  it("does not include any hashed /_next/static/ build chunk", () => {
    expect(SHELL_PRECACHE_PATHS.some((p) => p.startsWith("/_next/static/"))).toBe(false);
  });
});

describe("isShellStaticAssetPath", () => {
  it("recognizes every precached shell path", () => {
    for (const path of SHELL_PRECACHE_PATHS) {
      expect(isShellStaticAssetPath(path)).toBe(true);
    }
  });

  it("recognizes a hashed /_next/static/ build asset", () => {
    expect(isShellStaticAssetPath("/_next/static/chunks/abc123.js")).toBe(true);
  });

  it("rejects a tool route and an Ambient audio path", () => {
    expect(isShellStaticAssetPath("/stopwatch")).toBe(false);
    expect(isShellStaticAssetPath("/audio/ambient/rain.mp3")).toBe(false);
  });
});

describe("classifyRequest", () => {
  it("classifies a same-origin GET navigation to an unlisted tool route as shell-navigation", () => {
    expect(classifyRequest(request({ pathname: "/pomodoro-timer", isNavigation: true }))).toBe("shell-navigation");
  });

  it("classifies a same-origin GET for a hashed static asset as shell-static", () => {
    expect(classifyRequest(request({ pathname: "/_next/static/chunks/abc.js", isNavigation: false }))).toBe("shell-static");
  });

  it("classifies each known Ambient audio path as ambient-audio, not shell-static", () => {
    for (const path of AMBIENT_AUDIO_PATHS) {
      expect(classifyRequest(request({ pathname: path, isNavigation: false }))).toBe("ambient-audio");
    }
  });

  it("classifies a non-GET request as ignore, even for an otherwise-recognized path", () => {
    expect(classifyRequest(request({ method: "POST", pathname: "/audio/ambient/rain.mp3" }))).toBe("ignore");
    expect(classifyRequest(request({ method: "PUT" }))).toBe("ignore");
    expect(classifyRequest(request({ method: "DELETE" }))).toBe("ignore");
  });

  it("classifies a cross-origin request as ignore, even for an otherwise-recognized path", () => {
    expect(classifyRequest(request({ sameOrigin: false, pathname: "/audio/ambient/rain.mp3" }))).toBe("ignore");
    expect(classifyRequest(request({ sameOrigin: false, isNavigation: true }))).toBe("ignore");
  });

  it("classifies an unrecognized same-origin GET non-navigation path as ignore", () => {
    expect(classifyRequest(request({ pathname: "/api/unknown", isNavigation: false }))).toBe("ignore");
  });
});

describe("isObsoleteIgniwatchCache", () => {
  it("is false for every current cache name", () => {
    for (const name of CURRENT_CACHE_NAMES) {
      expect(isObsoleteIgniwatchCache(name)).toBe(false);
    }
  });

  it("is true for an old, igniwatch-prefixed version no longer current", () => {
    expect(isObsoleteIgniwatchCache("igniwatch-shell-v0")).toBe(true);
    expect(isObsoleteIgniwatchCache("igniwatch-ambient-v0")).toBe(true);
  });

  it("is false for a cache name not owned by igniwatch, regardless of staleness", () => {
    expect(isObsoleteIgniwatchCache("some-other-app-cache-v1")).toBe(false);
    expect(isObsoleteIgniwatchCache("workbox-precache-v2")).toBe(false);
  });

  it("current cache names are exactly the shell and Ambient caches", () => {
    expect(CURRENT_CACHE_NAMES).toEqual([SHELL_CACHE_NAME, AMBIENT_CACHE_NAME]);
  });
});

describe("networkFirstThenCache — offline cache-retrieval fix", () => {
  it("retrieves a Vary-bearing cached navigation via the offline fallback (the regression this round fixes)", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/");
    const cachedResponse = new Response("cached shell");
    await cache.put(request, cachedResponse);

    // Simulate offline: the network fetch rejects.
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("network error"));

    const result = await networkFirstThenCache(request, cache, fetchImpl);

    expect(result).toBe(cachedResponse);
  });

  it("would NOT have found the entry without ignoreVary — proving the fake models the real bug", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/");
    await cache.put(request, new Response("cached shell"));

    const strictMatch = await cache.match(request);
    expect(strictMatch).toBeUndefined();

    const ignoreVaryMatch = await cache.match(request, { ignoreVary: true });
    expect(ignoreVaryMatch).toBeDefined();
  });

  it("prefers a fresh network response over the cache when the network succeeds", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/stopwatch");
    await cache.put(request, new Response("stale cached copy"));
    const freshResponse = new Response("fresh network copy", { status: 200 });
    const fetchImpl = vi.fn().mockResolvedValue(freshResponse);

    const result = await networkFirstThenCache(request, cache, fetchImpl);

    expect(result).toBe(freshResponse);
  });

  it("caches a successful network response for next time", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/countdown-timer");
    const response = new Response("page", { status: 200 });
    const fetchImpl = vi.fn().mockResolvedValue(response);

    await networkFirstThenCache(request, cache, fetchImpl);

    expect(cache.entries.has(request.url)).toBe(true);
  });

  it("resolves to a clean error response, not a rejection, for a never-visited route while offline", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/never-visited");
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("network error"));

    const result = await networkFirstThenCache(request, cache, fetchImpl);

    expect(result).toBeInstanceOf(Response);
    expect(result.type).toBe("error");
  });
});

describe("cacheFirstThenStore — offline failure handling fix", () => {
  it("resolves to a clean error response (never an unhandled rejection) when uncached and offline", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/_next/static/chunks/never-fetched.js");
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("network error"));

    await expect(cacheFirstThenStore(request, cache, fetchImpl)).resolves.toBeInstanceOf(Response);
    const result = await cacheFirstThenStore(request, cache, fetchImpl);
    expect(result.type).toBe("error");
  });

  it("serves from cache without calling fetch when already cached", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/icons/icon-192.png");
    const cachedResponse = new Response("icon bytes");
    await cache.put(request, cachedResponse);
    const fetchImpl = vi.fn();

    const result = await cacheFirstThenStore(request, cache, fetchImpl);

    expect(result).toBe(cachedResponse);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("caches a successful network response for next time", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/audio/ambient/rain.mp3");
    const response = new Response("audio bytes", { status: 200 });
    const fetchImpl = vi.fn().mockResolvedValue(response);

    await cacheFirstThenStore(request, cache, fetchImpl);

    expect(cache.entries.has(request.url)).toBe(true);
  });

  it("does not cache an unsuccessful network response", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/audio/ambient/wind.mp3");
    const response = new Response("not found", { status: 404 });
    const fetchImpl = vi.fn().mockResolvedValue(response);

    await cacheFirstThenStore(request, cache, fetchImpl);

    expect(cache.entries.has(request.url)).toBe(false);
  });
});

describe("isCoreToolRoutePath", () => {
  it("accepts every allow-listed core tool route", () => {
    for (const path of CORE_TOOL_ROUTE_PATHS) {
      expect(isCoreToolRoutePath(path)).toBe(true);
    }
  });

  it("rejects Alarms, Ambient Sounds, and other non-core routes", () => {
    expect(isCoreToolRoutePath("/alarms")).toBe(false);
    expect(isCoreToolRoutePath("/ambient-sounds")).toBe(false);
    expect(isCoreToolRoutePath("/")).toBe(false);
    expect(isCoreToolRoutePath("/reminders")).toBe(false);
    expect(isCoreToolRoutePath("/random")).toBe(false);
  });

  it("contains exactly the five expected core tool routes", () => {
    expect(CORE_TOOL_ROUTE_PATHS).toEqual([
      "/stopwatch",
      "/countdown-timer",
      "/pomodoro-timer",
      "/world-clock",
      "/time-zone-converter",
    ]);
  });
});

describe("isRouteVisitedMessage", () => {
  it("accepts a well-formed message", () => {
    expect(isRouteVisitedMessage({ type: ROUTE_VISITED_MESSAGE_TYPE, pathname: "/world-clock" })).toBe(true);
  });

  it("rejects null, undefined, and non-object data", () => {
    expect(isRouteVisitedMessage(null)).toBe(false);
    expect(isRouteVisitedMessage(undefined)).toBe(false);
    expect(isRouteVisitedMessage("a string")).toBe(false);
    expect(isRouteVisitedMessage(42)).toBe(false);
  });

  it("rejects a message with the wrong type value", () => {
    expect(isRouteVisitedMessage({ type: "something-else", pathname: "/world-clock" })).toBe(false);
  });

  it("rejects a message with a missing or non-string pathname", () => {
    expect(isRouteVisitedMessage({ type: ROUTE_VISITED_MESSAGE_TYPE })).toBe(false);
    expect(isRouteVisitedMessage({ type: ROUTE_VISITED_MESSAGE_TYPE, pathname: 42 })).toBe(false);
    expect(isRouteVisitedMessage({ type: ROUTE_VISITED_MESSAGE_TYPE, pathname: null })).toBe(false);
  });
});

describe("cacheRouteOnVisit — Phase 9D genuine-visit caching", () => {
  it("fetches and caches an uncached, allow-listed core tool route", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/world-clock");
    const response = new Response("<html>World Clock</html>", { status: 200 });
    const fetchImpl = vi.fn().mockResolvedValue(response);

    await cacheRouteOnVisit(request, cache, fetchImpl, new Set());

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(cache.entries.has(request.url)).toBe(true);
  });

  it("does nothing for a route outside the core-tool allow-list", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/alarms");
    const fetchImpl = vi.fn();

    await cacheRouteOnVisit(request, cache, fetchImpl, new Set());

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(cache.entries.has(request.url)).toBe(false);
  });

  it("does not fetch again when the route is already cached", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/pomodoro-timer");
    await cache.put(request, new Response("already cached"));
    const fetchImpl = vi.fn();

    await cacheRouteOnVisit(request, cache, fetchImpl, new Set());

    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("does not cache a failed network fetch", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/stopwatch");
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("network error"));

    await cacheRouteOnVisit(request, cache, fetchImpl, new Set());

    expect(cache.entries.has(request.url)).toBe(false);
  });

  it("does not cache a non-OK network response", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/countdown-timer");
    const fetchImpl = vi.fn().mockResolvedValue(new Response("not found", { status: 404 }));

    await cacheRouteOnVisit(request, cache, fetchImpl, new Set());

    expect(cache.entries.has(request.url)).toBe(false);
  });

  it("the fetched request carries no RSC headers, so the response can never be an RSC payload", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/time-zone-converter");
    const fetchImpl = vi.fn().mockResolvedValue(new Response("<html></html>", { status: 200 }));

    await cacheRouteOnVisit(request, cache, fetchImpl, new Set());

    const fetchedRequest = fetchImpl.mock.calls[0][0] as Request;
    expect(fetchedRequest.headers.get("rsc")).toBeNull();
    expect(fetchedRequest.headers.get("next-router-prefetch")).toBeNull();
    expect(fetchedRequest.url).toBe(request.url);
  });

  it("only triggers one in-flight fetch for concurrent visit reports of the same pathname", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/world-clock");
    let resolveFetch!: (response: Response) => void;
    const fetchImpl = vi.fn().mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveFetch = resolve;
      }),
    );
    const inFlight = new Set<string>();

    const first = cacheRouteOnVisit(request, cache, fetchImpl, inFlight);
    const second = cacheRouteOnVisit(request, cache, fetchImpl, inFlight);

    resolveFetch(new Response("<html></html>", { status: 200 }));
    await Promise.all([first, second]);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it("removes the pathname from the in-flight set after completion, allowing a later visit to fetch again if still uncached", async () => {
    const cache = createFakeCache();
    const request = new Request("https://example.test/world-clock");
    const inFlight = new Set<string>();
    const failingFetch = vi.fn().mockRejectedValue(new TypeError("network error"));

    await cacheRouteOnVisit(request, cache, failingFetch, inFlight);
    expect(inFlight.size).toBe(0);

    const succeedingFetch = vi.fn().mockResolvedValue(new Response("<html></html>", { status: 200 }));
    await cacheRouteOnVisit(request, cache, succeedingFetch, inFlight);

    expect(succeedingFetch).toHaveBeenCalledTimes(1);
    expect(cache.entries.has(request.url)).toBe(true);
  });
});
