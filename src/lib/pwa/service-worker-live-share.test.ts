import { describe, expect, it, vi } from "vitest";
import {
  classifyRequest,
  isNeverCachedPath,
  networkOnlyWithOfflineFallback,
  OFFLINE_FALLBACK_PATH,
  purgeNeverCachedEntries,
  type CacheLike,
} from "./service-worker-policy";

const ORIGIN = "https://example.test";

describe("isNeverCachedPath", () => {
  it.each([
    ["/live", true],
    ["/live/countdown/AAAAAAAAAAAAAAAAAAAAAA", true],
    ["/api", true],
    ["/api/live/countdown", true],
    ["/api/live/countdown/AAAAAAAAAAAAAAAAAAAAAA", true],
    ["/api/owner/analytics", true],
    ["/owner", true],
    ["/owner/analytics", true],
    ["/owner/login", true],
    ["/ownership", false],
    ["/countdown-timer", false],
    ["/livestream", false],
    ["/apiary", false],
    ["/", false],
  ])("%s -> %s", (pathname, expected) => {
    expect(isNeverCachedPath(pathname)).toBe(expected);
  });
});

describe("classifyRequest for live sharing", () => {
  const base = { method: "GET", sameOrigin: true };
  it("sends live-share navigations to the network-only strategy", () => {
    expect(classifyRequest({ ...base, pathname: "/live/countdown/x", isNavigation: true })).toBe("network-only-navigation");
  });
  it("ignores live-share subresource/RSC fetches and all API requests (never cached)", () => {
    expect(classifyRequest({ ...base, pathname: "/live/countdown/x", isNavigation: false })).toBe("ignore");
    expect(classifyRequest({ ...base, pathname: "/api/live/countdown/x", isNavigation: false })).toBe("ignore");
    expect(classifyRequest({ ...base, pathname: "/api/live/countdown/x", isNavigation: true })).toBe("network-only-navigation");
  });
  it("leaves existing tool-page classification unchanged", () => {
    expect(classifyRequest({ ...base, pathname: "/countdown-timer", isNavigation: true })).toBe("shell-navigation");
    expect(classifyRequest({ ...base, pathname: "/_next/static/chunk.js", isNavigation: false })).toBe("shell-static");
  });
});

function fakeCache(entries: Record<string, string>) {
  const store = new Map(Object.entries(entries).map(([path, body]) => [`${ORIGIN}${path}`, body]));
  const cache: CacheLike & { keys(): Promise<Request[]>; delete(r: Request): Promise<boolean> } = {
    match: vi.fn(async (request: Request) => {
      const body = store.get(request.url);
      return body === undefined ? undefined : new Response(body);
    }),
    put: vi.fn(async (request: Request, response: Response) => {
      store.set(request.url, await response.text());
    }),
    keys: async () => [...store.keys()].map((url) => new Request(url)),
    delete: async (request: Request) => store.delete(request.url),
  };
  return { cache, store };
}

describe("networkOnlyWithOfflineFallback", () => {
  const livePage = `/live/countdown/AAAAAAAAAAAAAAAAAAAAAA`;

  it("returns the network response and never writes to the cache", async () => {
    const { cache } = fakeCache({});
    const response = await networkOnlyWithOfflineFallback(new Request(ORIGIN + livePage), cache, async () => new Response("live"));
    expect(await response.text()).toBe("live");
    expect(cache.put).not.toHaveBeenCalled();
  });

  it("offline: never serves a previously cached copy of the live page — serves the offline page instead", async () => {
    const { cache } = fakeCache({ [livePage]: "STALE LIVE PAGE", [OFFLINE_FALLBACK_PATH]: "offline page" });
    const response = await networkOnlyWithOfflineFallback(new Request(ORIGIN + livePage), cache, async () => {
      throw new TypeError("offline");
    });
    expect(await response.text()).toBe("offline page");
  });

  it("offline with no fallback cached: a clean network error", async () => {
    const { cache } = fakeCache({});
    const response = await networkOnlyWithOfflineFallback(new Request(ORIGIN + livePage), cache, async () => {
      throw new TypeError("offline");
    });
    expect(response.type).toBe("error");
  });
});

describe("purgeNeverCachedEntries", () => {
  it("deletes only live-share/API entries and keeps tool pages and assets", async () => {
    const { cache, store } = fakeCache({
      "/live/countdown/AAAAAAAAAAAAAAAAAAAAAA": "a",
      "/live/countdown/BBBBBBBBBBBBBBBBBBBBBB": "b",
      "/api/live/countdown/AAAAAAAAAAAAAAAAAAAAAA": "c",
      "/countdown-timer": "tool",
      "/": "home",
      "/offline.html": "offline",
      "/_next/static/chunk.js": "js",
    });
    expect(await purgeNeverCachedEntries(cache)).toBe(3);
    expect([...store.keys()].map((url) => new URL(url).pathname).sort()).toEqual([
      "/",
      "/_next/static/chunk.js",
      "/countdown-timer",
      "/offline.html",
    ]);
  });
});
