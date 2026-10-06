import { describe, expect, it, vi } from "vitest";
import {
  AMBIENT_AUDIO_PATHS,
  AMBIENT_CACHE_NAME,
  CURRENT_CACHE_NAMES,
  SHELL_CACHE_NAME,
  SHELL_PRECACHE_PATHS,
  cacheFirstThenStore,
  classifyRequest,
  isAmbientAudioPath,
  isObsoleteIgniwatchCache,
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
