import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createFileAnalyticsStore } from "./analytics-store";

let directory: string;

beforeEach(async () => {
  directory = await fs.mkdtemp(path.join(os.tmpdir(), "igniwatch-analytics-"));
});

afterEach(async () => {
  await fs.rm(directory, { recursive: true, force: true });
});

const NOW = Date.UTC(2026, 11, 2, 12);

describe("createFileAnalyticsStore", () => {
  it("persists counts so a new store (a restarted server) reads them back", async () => {
    const first = createFileAnalyticsStore(directory, "UTC");
    await first.record({ tool: "stopwatch", kind: "visit" }, NOW);
    await first.record({ tool: "stopwatch", kind: "start" }, NOW);
    await first.record({ tool: "pomodoro", kind: "visit" }, NOW);

    const restarted = createFileAnalyticsStore(directory, "UTC");
    const counts = await restarted.read();
    expect(counts.days["2026-12-02"].stopwatch).toEqual({ visits: 1, starts: 1 });
    expect(counts.days["2026-12-02"].pomodoro).toEqual({ visits: 1, starts: 0 });
  });

  it("loses nothing under a burst of concurrent events (writes coalesce, last write has all)", async () => {
    const store = createFileAnalyticsStore(directory, "UTC");
    await Promise.all(Array.from({ length: 50 }, () => store.record({ tool: "countdown", kind: "visit" }, NOW)));
    const reread = await createFileAnalyticsStore(directory, "UTC").read();
    expect(reread.days["2026-12-02"].countdown.visits).toBe(50);
    expect((await fs.readdir(directory)).filter((name) => name.endsWith(".tmp"))).toEqual([]);
  });

  it("stores only day keys and counters: no addresses, agents or identifiers", async () => {
    const store = createFileAnalyticsStore(directory, "UTC");
    await store.record({ tool: "stopwatch", kind: "visit" }, NOW);
    const raw = JSON.parse(await fs.readFile(path.join(directory, "counts.json"), "utf8"));
    expect(Object.keys(raw)).toEqual(["version", "days"]);
    expect(Object.keys(raw.days)).toEqual(["2026-12-02"]);
    expect(raw.days["2026-12-02"]).toEqual({
      stopwatch: { visits: 1, starts: 0 },
      countdown: { visits: 0, starts: 0 },
      pomodoro: { visits: 0, starts: 0 },
    });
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
    expect((await store.read()).days["2026-12-02"].stopwatch.visits).toBe(1);
  });

  it("creates its directory on first write", async () => {
    const nested = path.join(directory, "a", "b");
    await createFileAnalyticsStore(nested, "UTC").record({ tool: "pomodoro", kind: "start" }, NOW);
    expect(await fs.readdir(nested)).toEqual(["counts.json"]);
  });
});
