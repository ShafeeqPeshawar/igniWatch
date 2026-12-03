import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createFileAnalyticsStore } from "./analytics-store";

let directory: string;
const FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "igniwatch-analytics-"));
});

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true });
});

const NOW = Date.UTC(2026, 11, 3, 12);

describe("createFileAnalyticsStore", () => {
  it("persists counts (with countries) so a new store, i.e. a restarted server, reads them back", async () => {
    const first = createFileAnalyticsStore(directory, "UTC");
    await first.record({ tool: "stopwatch", kind: "visit" }, NOW);
    await first.record({ tool: "stopwatch", kind: "action" }, NOW, "PK");
    await first.record({ tool: "ambient-sounds", kind: "visit" }, NOW, "unknown");

    const restarted = createFileAnalyticsStore(directory, "UTC");
    const counts = await restarted.read();
    expect(counts.days["2026-12-03"].stopwatch).toEqual({ visits: 1, actions: 1, countries: { PK: { visits: 0, actions: 1 } } });
    expect(counts.days["2026-12-03"]["ambient-sounds"]).toEqual({ visits: 1, actions: 0, countries: { unknown: { visits: 1, actions: 0 } } });
  });

  it("loses nothing under a burst of concurrent events (writes coalesce, last write has all)", async () => {
    const store = createFileAnalyticsStore(directory, "UTC");
    await Promise.all(Array.from({ length: 50 }, (_, i) => store.record({ tool: "countdown", kind: "visit" }, NOW, i % 2 ? "US" : null)));
    const reread = await createFileAnalyticsStore(directory, "UTC").read();
    expect(reread.days["2026-12-03"].countdown).toEqual({ visits: 50, actions: 0, countries: { US: { visits: 25, actions: 0 } } });
    expect((await fs.readdir(directory)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("stores only day keys, tools, country codes and counters: no addresses, agents or identifiers", async () => {
    const store = createFileAnalyticsStore(directory, "UTC");
    await store.record({ tool: "world-clock", kind: "action" }, NOW, "GB");
    const raw = await fs.readFile(path.join(directory, "counts.json"), "utf8");
    expect(JSON.parse(raw)).toEqual({
      version: 2,
      days: { "2026-12-03": { "world-clock": { visits: 0, actions: 1, countries: { GB: { visits: 0, actions: 1 } } } } },
    });
  });

  it("reads a first-release (version 1) file with totals intact and rewrites it as version 2 on the next event", async () => {
    await fs.copyFile(path.join(FIXTURES, "counts-v1.json"), path.join(directory, "counts.json"));
    const store = createFileAnalyticsStore(directory, "UTC");
    expect((await store.read()).days["2026-12-02"].countdown).toEqual({ visits: 2, actions: 3 });
    await store.record({ tool: "alarms", kind: "action" }, NOW, "AU");
    const raw = JSON.parse(await fs.readFile(path.join(directory, "counts.json"), "utf8"));
    expect(raw.version).toBe(2);
    expect(raw.days["2026-12-02"]).toEqual({
      stopwatch: { visits: 2, actions: 2 },
      countdown: { visits: 2, actions: 3 },
      pomodoro: { visits: 2, actions: 2 },
    });
    expect(raw.days["2026-11-28"].stopwatch).toEqual({ visits: 5, actions: 1 });
    expect(raw.days["2026-12-03"].alarms).toEqual({ visits: 0, actions: 1, countries: { AU: { visits: 0, actions: 1 } } });
  });

  it("uses the configured time zone for the day", async () => {
    const store = createFileAnalyticsStore(directory, "Asia/Karachi");
    await store.record({ tool: "stopwatch", kind: "visit" }, Date.UTC(2026, 11, 2, 23, 30));
    expect(Object.keys((await store.read()).days)).toEqual(["2026-12-03"]);
  });

  it("moves a corrupt file aside instead of overwriting it, then counts from zero", async () => {
    await fs.writeFile(path.join(directory, "counts.json"), "{not json", "utf8");
    const store = createFileAnalyticsStore(directory, "UTC");
    const original = console.error;
    console.error = () => undefined;
    try {
      await store.record({ tool: "stopwatch", kind: "visit" }, NOW);
    } finally {
      console.error = original;
    }
    const files = await fs.readdir(directory);
    expect(files.some((name) => /^counts\.corrupt-\d+\.json$/.test(name))).toBe(true);
    expect((await store.read()).days["2026-12-03"].stopwatch).toEqual({ visits: 1, actions: 0 });
  });

  it("creates its directory on first write", async () => {
    const nested = path.join(directory, "a", "b");
    await createFileAnalyticsStore(nested, "UTC").record({ tool: "pomodoro", kind: "action" }, NOW);
    expect(await fs.readdir(nested)).toEqual(["counts.json"]);
  });
});
