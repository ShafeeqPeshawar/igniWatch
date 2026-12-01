import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

/**
 * Phase 9F — a genuine bug (`self.registration.waiting === self` in
 * public/sw.js's message handler, comparing two object types that can
 * never be equal) shipped and passed every existing test, because
 * nothing anywhere ever executed public/sw.js's own source — only the
 * hand-kept-in-sync TypeScript mirror (service-worker-policy.ts) was
 * ever tested, and that mirror never had an equivalent "call
 * skipWaiting()" function to test in the first place (it's an
 * inherently SW-global-only side effect). This file closes that gap by
 * loading the *actual* public/sw.js source into a small, controlled fake
 * Service Worker environment — Node's built-in `vm` module, no new
 * dependency — and driving its real `message`/`install` listeners
 * directly, rather than re-describing their intended behavior in a
 * separate, parallel implementation that could drift from the real file
 * exactly the way the TypeScript mirror already once did.
 */
const SW_SOURCE_PATH = path.resolve(fileURLToPath(new URL(".", import.meta.url)), "../../../public/sw.js");
const SW_SOURCE = readFileSync(SW_SOURCE_PATH, "utf8");

type FakeEvent = { data?: unknown; waitUntil?: (promise: Promise<unknown>) => void };

function loadServiceWorker() {
  const listeners = new Map<string, Array<(event: FakeEvent) => void>>();
  const skipWaiting = vi.fn();
  const fakeCache = {
    match: vi.fn().mockResolvedValue(undefined),
    put: vi.fn().mockResolvedValue(undefined),
    addAll: vi.fn().mockResolvedValue(undefined),
  };

  const self = {
    addEventListener(type: string, listener: (event: FakeEvent) => void) {
      const existing = listeners.get(type) ?? [];
      existing.push(listener);
      listeners.set(type, existing);
    },
    removeEventListener() {},
    skipWaiting,
    registration: { waiting: null as unknown, installing: null as unknown },
    clients: { claim: vi.fn().mockResolvedValue(undefined) },
    location: { origin: "https://example.test" },
  };

  const context = vm.createContext({
    self,
    caches: {
      open: vi.fn().mockResolvedValue(fakeCache),
      keys: vi.fn().mockResolvedValue([]),
      delete: vi.fn().mockResolvedValue(true),
    },
    fetch: vi.fn().mockRejectedValue(new TypeError("no network in this sandbox")),
    Request,
    Response,
    Headers,
    URL,
    Promise,
    Set,
    console,
  });

  vm.runInContext(SW_SOURCE, context, { filename: "sw.js" });

  function dispatch(type: string, event: FakeEvent): Promise<unknown> {
    const waited: Promise<unknown>[] = [];
    const fullEvent: FakeEvent = { ...event, waitUntil: (promise) => waited.push(promise) };
    for (const listener of listeners.get(type) ?? []) listener(fullEvent);
    return Promise.allSettled(waited);
  }

  return { dispatch, skipWaiting };
}

/**
 * Live sharing — drives the real public/sw.js fetch and activate
 * handlers against a fake shell cache that already holds a live-share
 * page (as one cached by the pre-exclusion Service Worker would).
 */
function loadServiceWorkerWithCache(initial: Record<string, string>, online: boolean) {
  const origin = "https://example.test";
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const store = new Map(Object.entries(initial).map(([p, body]) => [origin + p, body]));
  const cache = {
    match: vi.fn(async (request: Request) => (store.has(request.url) ? new Response(store.get(request.url)) : undefined)),
    put: vi.fn(async (request: Request, response: Response) => {
      store.set(request.url, await response.text());
    }),
    addAll: vi.fn().mockResolvedValue(undefined),
    keys: vi.fn(async () => [...store.keys()].map((url) => new Request(url))),
    delete: vi.fn(async (request: Request) => store.delete(request.url)),
  };
  const fetchMock = vi.fn(async (request: Request) => {
    if (!online) throw new TypeError("offline");
    return new Response(`network:${new URL(request.url).pathname}`);
  });
  const context = vm.createContext({
    self: {
      addEventListener(type: string, listener: (event: unknown) => void) {
        listeners.set(type, [...(listeners.get(type) ?? []), listener]);
      },
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn().mockResolvedValue(undefined) },
      location: { origin },
    },
    caches: {
      open: vi.fn().mockResolvedValue(cache),
      keys: vi.fn().mockResolvedValue(["igniwatch-shell-v1", "igniwatch-ambient-v1"]),
      delete: vi.fn().mockResolvedValue(true),
    },
    fetch: fetchMock,
    Request,
    Response,
    Headers,
    URL,
    Promise,
    Set,
    console,
  });
  vm.runInContext(SW_SOURCE, context, { filename: "sw.js" });

  async function navigate(pathname: string): Promise<{ handled: boolean; body?: string; type?: string }> {
    let responded: Promise<Response> | null = null;
    // A plain object, not a real Request: a Request constructed in Node
    // can't carry mode "navigate", which is what the SW checks.
    const request = { url: origin + pathname, method: "GET", mode: "navigate" };
    for (const listener of listeners.get("fetch") ?? []) {
      listener({ request, respondWith: (p: Promise<Response>) => (responded = p) });
    }
    if (responded === null) return { handled: false };
    const response: Response = await responded;
    return { handled: true, type: response.type, body: response.type === "error" ? undefined : await response.text() };
  }

  async function activate() {
    const waited: Promise<unknown>[] = [];
    for (const listener of listeners.get("activate") ?? []) listener({ waitUntil: (p: Promise<unknown>) => waited.push(p) });
    await Promise.all(waited);
  }

  return { navigate, activate, store, cache, fetchMock };
}

describe("public/sw.js's actual live-share handling", () => {
  const LIVE = "/live/countdown/AAAAAAAAAAAAAAAAAAAAAA";

  it("offline: a previously cached live-share page is NOT served; the offline page is", async () => {
    const sw = loadServiceWorkerWithCache({ [LIVE]: "STALE LIVE PAGE", "/offline.html": "OFFLINE PAGE" }, false);
    const result = await sw.navigate(LIVE);
    expect(result).toEqual({ handled: true, type: "default", body: "OFFLINE PAGE" });
  });

  it("online: a live-share navigation goes to the network and is never cached", async () => {
    const sw = loadServiceWorkerWithCache({}, true);
    const result = await sw.navigate(LIVE);
    expect(result.body).toBe(`network:${LIVE}`);
    expect(sw.cache.put).not.toHaveBeenCalled();
    expect(sw.store.has(`https://example.test${LIVE}`)).toBe(false);
  });

  it("online: an ordinary tool page is still network-first and cached (unchanged)", async () => {
    const sw = loadServiceWorkerWithCache({}, true);
    await sw.navigate("/countdown-timer");
    expect(sw.store.get("https://example.test/countdown-timer")).toBe("network:/countdown-timer");
  });

  it("offline: an ordinary cached tool page is still served (unchanged)", async () => {
    const sw = loadServiceWorkerWithCache({ "/countdown-timer": "CACHED TOOL", "/offline.html": "OFFLINE PAGE" }, false);
    expect((await sw.navigate("/countdown-timer")).body).toBe("CACHED TOOL");
  });

  it("activate purges previously cached live-share and API entries, keeping everything else", async () => {
    const sw = loadServiceWorkerWithCache(
      {
        [LIVE]: "STALE",
        "/api/live/countdown/AAAAAAAAAAAAAAAAAAAAAA": "STALE API",
        "/countdown-timer": "tool",
        "/offline.html": "offline",
      },
      true,
    );
    await sw.activate();
    expect([...sw.store.keys()].map((url) => new URL(url).pathname).sort()).toEqual(["/countdown-timer", "/offline.html"]);
  });
});

describe("public/sw.js's actual message handler — Phase 9F skipWaiting fix", () => {
  it("calls self.skipWaiting() for a valid SKIP_WAITING message", async () => {
    const { dispatch, skipWaiting } = loadServiceWorker();

    await dispatch("message", { data: { type: "igniwatch-skip-waiting" } });

    expect(skipWaiting).toHaveBeenCalledTimes(1);
  });

  it("does not call skipWaiting() for an invalid or unrelated message", async () => {
    const { dispatch, skipWaiting } = loadServiceWorker();

    await dispatch("message", { data: { type: "something-else" } });
    await dispatch("message", { data: null });
    await dispatch("message", { data: "a string" });
    await dispatch("message", { data: { type: "igniwatch-skip-waiting-typo" } });

    expect(skipWaiting).not.toHaveBeenCalled();
  });

  it("never calls skipWaiting() automatically on install", async () => {
    const { dispatch, skipWaiting } = loadServiceWorker();

    await dispatch("install", {});

    expect(skipWaiting).not.toHaveBeenCalled();
  });

  it("still routes an existing route-visited message to its own handling, unaffected by the SKIP_WAITING fix", async () => {
    const { dispatch, skipWaiting } = loadServiceWorker();

    await dispatch("message", { data: { type: "igniwatch-route-visited", pathname: "/stopwatch" } });

    expect(skipWaiting).not.toHaveBeenCalled();
  });
});
