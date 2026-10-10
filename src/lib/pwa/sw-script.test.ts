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
