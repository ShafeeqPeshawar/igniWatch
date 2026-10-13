/**
 * Phase 9G-A — hydration-safe initial-state resolution for the Time Zone
 * Converter. `useTimeZoneConverter` previously read `localStorage` and
 * `resolveLocalTimeZone()` directly inside plain `useState` lazy
 * initializers — correct on the client, but for a *statically generated*
 * route (confirmed `○ (Static)` in every build) that initializer also
 * runs once, server-side, at build time, and its result is frozen into
 * the static HTML. The server has no `localStorage` at all (so it always
 * resolved the "nothing stored" first-visit defaults) and resolves
 * `Date.now()`/the local time zone at whatever moment the build happened
 * to run — neither matches a real visitor's own browser state or the
 * actual moment they load the page, producing a genuine, reproducible
 * React hydration failure (confirmed via human browser testing, both
 * with and without a saved preference, in both a normal session and a
 * fresh Incognito one).
 *
 * This is the exact failure mode `use-world-clock.ts`'s own `locations`/
 * `hourFormat` stores already fixed once (Phase 6D4.1): a deterministic,
 * environment-independent `getServerSnapshot` (so the server render and
 * the client's hydrating render agree by construction, never by luck)
 * feeding `useSyncExternalStore`, with the *real* value resolved lazily
 * and cached only once genuinely on the client. That fix was never
 * ported to this hook — this module ports it, as plain, dependency-free
 * factory functions kept here (not inline in the hook) specifically so
 * the deterministic defaults and each store's snapshot/commit behavior
 * are directly unit-testable without React, matching this codebase's
 * existing domain/hook split.
 *
 * Each `createConverter*Store` factory returns a *fresh* closure — the
 * hook imports one ready-made singleton instance of each (below), the
 * same shape World Clock's own module-level singletons have, but a test
 * can call the factory directly for an isolated instance with no shared
 * cache between cases, avoiding any module-reset trickery.
 *
 * `targets`' own first-visit example set must exclude whichever example
 * city matches the *source's* resolved zone — and source is itself a
 * restored, stateful preference, not a fixed environment call the way
 * World Clock's Local-zone exclusion is (World Clock has no source
 * selector; Local is simply always a given). `createConverterTargetsStore`
 * takes the source store as an explicit parameter and calls its
 * `getSnapshot()` directly — a plain function call against the same
 * cached closure the hook also reads via `useSyncExternalStore`, not a
 * second React hook or an effect — so by the time targets' own snapshot
 * is resolved, source's real stored value (if any) is already resolved
 * and cached, within the same render pass. The *server* snapshot for
 * every store here stays a fixed, literal constant, never computed from
 * another store's value — the server has no real `localStorage` for any
 * of the three preferences, so there is nothing genuine to cross-reference
 * at that point regardless.
 */

import { LOCAL_SOURCE, resolveStoredSource, serializeSource, type ConverterSource } from "./converter-source";
import {
  resolveExampleTargets,
  resolveInitialTargets,
  serializeTargets,
  type ConverterTarget,
} from "./converter-target";
import { resolveStoredHourFormat, type HourFormat } from "./timezone-format";
import { resolveLocalTimeZone } from "./resolve-local-timezone";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";

export const SOURCE_STORAGE_KEY = "igniwatch-converter-source";
export const TARGETS_STORAGE_KEY = "igniwatch-converter-targets";
// Deliberately the same key World Clock already uses — one sitewide
// 12/24-hour preference, not a second converter-specific one.
export const HOUR_FORMAT_STORAGE_KEY = "igniwatch-world-clock-hour-format";

/** The source's effective IANA zone — "local" defers to the live browser/OS zone, a city source carries its own fixed zone. */
export function resolveSourceZone(source: ConverterSource, localTimeZone: string): string {
  return source.kind === "local" ? localTimeZone : source.timeZone;
}

/** Real target ids: a genuinely random identifier, for actual use (adding a target, or seeding a real first visit). */
export function generateConverterTargetId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `target-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Fixed, non-random ids for the one deterministic default below — genuinely
// identical on every environment and every call, which `useSyncExternalStore`
// requires of `getServerSnapshot`. Mirrors use-world-clock.ts's own
// `seed-${seedIdCounter++}` pattern exactly.
let seedIdCounter = 0;
function generateSeedTargetId(): string {
  return `converter-seed-${seedIdCounter++}`;
}

export const DEFAULT_CONVERTER_SOURCE: ConverterSource = LOCAL_SOURCE;

/**
 * A fixed, zone-independent example set — resolved once, at module load,
 * against the same inert placeholder zone ("UTC", which never matches
 * any of the three example cities, so nothing gets excluded) World
 * Clock's own `DEFAULT_LOCATIONS` already uses, for the identical
 * reason: the server has no real source/zone to resolve, so the
 * deterministic default must not depend on one.
 */
export const DEFAULT_CONVERTER_TARGETS: ConverterTarget[] = resolveExampleTargets("UTC", generateSeedTargetId);

/** Locale-based default (resolveDefaultHourFormat) is environment-dependent for the same reason World Clock's own hourFormat default is — a fixed literal instead. */
export const DEFAULT_CONVERTER_HOUR_FORMAT: HourFormat = "24";

/** The deterministic placeholder for the arbitrary date/time being converted — never persisted, so there is nothing to "restore" beyond this; the real current-moment default is computed client-side only, after mount. Already a state the hook's own `isComplete`/`resolution` logic handles correctly (an incomplete conversion), not a new special case. */
export const DEFAULT_DATE_TIME_INPUT = { dateIso: "", hour: null as number | null, minute: null as number | null };

export type ConverterSourceStore = {
  getSnapshot(): ConverterSource;
  getServerSnapshot(): ConverterSource;
  subscribe(listener: () => void): () => void;
  commit(next: ConverterSource): void;
};

export function createConverterSourceStore(): ConverterSourceStore {
  let cached: ConverterSource | null = null;
  const listeners = new Set<() => void>();

  return {
    getSnapshot() {
      if (cached === null) cached = resolveStoredSource(safeGetItem(SOURCE_STORAGE_KEY));
      return cached;
    },
    getServerSnapshot() {
      return DEFAULT_CONVERTER_SOURCE;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commit(next) {
      cached = next;
      safeSetItem(SOURCE_STORAGE_KEY, serializeSource(next));
      listeners.forEach((listener) => listener());
    },
  };
}

export type ConverterHourFormatStore = {
  getSnapshot(): HourFormat;
  getServerSnapshot(): HourFormat;
  subscribe(listener: () => void): () => void;
  commit(next: HourFormat): void;
};

export function createConverterHourFormatStore(): ConverterHourFormatStore {
  let cached: HourFormat | null = null;
  const listeners = new Set<() => void>();

  return {
    getSnapshot() {
      if (cached === null) cached = resolveStoredHourFormat(safeGetItem(HOUR_FORMAT_STORAGE_KEY));
      return cached;
    },
    getServerSnapshot() {
      return DEFAULT_CONVERTER_HOUR_FORMAT;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commit(next) {
      cached = next;
      safeSetItem(HOUR_FORMAT_STORAGE_KEY, next);
      listeners.forEach((listener) => listener());
    },
  };
}

export type ConverterTargetsStore = {
  getSnapshot(): ConverterTarget[];
  getServerSnapshot(): ConverterTarget[];
  subscribe(listener: () => void): () => void;
  commit(next: ConverterTarget[]): void;
};

/**
 * Takes the source store as an explicit parameter rather than importing a
 * singleton directly — the real app wires one real `sourceStore` instance
 * into this (see `converterTargetsStore` below), while a test can pass a
 * small fake `{ getSnapshot: () => someSource }` to exercise targets'
 * resolution under a specific, controlled source/zone combination without
 * needing to also stub localStorage for source.
 */
export function createConverterTargetsStore(sourceStore: { getSnapshot(): ConverterSource }): ConverterTargetsStore {
  let cached: ConverterTarget[] | null = null;
  const listeners = new Set<() => void>();

  return {
    getSnapshot() {
      if (cached === null) {
        const resolvedSourceZone = resolveSourceZone(sourceStore.getSnapshot(), resolveLocalTimeZone());
        cached = resolveInitialTargets(safeGetItem(TARGETS_STORAGE_KEY), resolvedSourceZone, generateConverterTargetId);
      }
      return cached;
    },
    getServerSnapshot() {
      return DEFAULT_CONVERTER_TARGETS;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    commit(next) {
      cached = next;
      safeSetItem(TARGETS_STORAGE_KEY, serializeTargets(next));
      listeners.forEach((listener) => listener());
    },
  };
}

// Ready-made singletons for the hook to import directly — one real
// instance for the application's whole lifetime, exactly mirroring
// use-world-clock.ts's own module-level singleton shape.
export const converterSourceStore = createConverterSourceStore();
export const converterHourFormatStore = createConverterHourFormatStore();
export const converterTargetsStore = createConverterTargetsStore(converterSourceStore);
