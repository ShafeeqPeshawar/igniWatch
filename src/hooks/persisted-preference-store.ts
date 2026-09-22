"use client";

import { useCallback, useSyncExternalStore } from "react";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";

/**
 * A small factory for a hydration-safe, localStorage-persisted string
 * preference — the exact `useSyncExternalStore` shape
 * `use-stopwatch-display-mode.ts` and `use-world-clock-display-mode.ts`
 * each hand-wrote independently (see docs/ARCHITECTURE.md, Phase
 * 6D3.1/6D4.1). Phase 6E2 needs four more preferences with that identical
 * shape (Stopwatch/World Clock analog face and accent) — a third and
 * fourth near-duplicate, not a hypothetical future need, which is what
 * justifies extracting it now rather than hand-writing it a third and
 * fourth time (the same "extract on genuine repeated use" discipline this
 * codebase already applies elsewhere — isTypingTarget, the shared clock
 * stores in lib/timing/clock-store.ts).
 *
 * `getServerSnapshot` always returns the fixed `defaultValue`,
 * unconditionally — the server render and the client's first/hydrating
 * render match by construction, exactly like every other persisted
 * preference in this app. `getSnapshot` lazily resolves and module-caches
 * the real stored value on first real read, via the caller-supplied pure
 * resolver. Restoration only ever *reads*: nothing here calls
 * `safeSetItem` except `commit`, which each caller wires to explicit user
 * interaction only (not yet wired to anything in Phase 6E2 — see
 * docs/ARCHITECTURE.md).
 *
 * Each call to this factory creates its own independent closure (its own
 * `cached`/`listeners`) — this is what makes four separately-created
 * stores independent of one another by construction, not by convention:
 * there is no shared module-level state between them.
 *
 * The two existing display-mode hooks are deliberately NOT refactored onto
 * this factory — they are approved, tested, and already committed;
 * retrofitting a working, already-reviewed implementation onto a new
 * shared helper for its own sake is not this phase's job.
 */
export function createPersistedPreferenceStore<T extends string>(
  storageKey: string,
  resolve: (raw: string | null) => T,
  defaultValue: T,
) {
  const listeners = new Set<() => void>();
  let cached: T | null = null;

  function getSnapshot(): T {
    if (cached === null) {
      cached = resolve(safeGetItem(storageKey));
    }
    return cached;
  }

  function getServerSnapshot(): T {
    return defaultValue;
  }

  function subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  function commit(next: T): void {
    cached = next;
    safeSetItem(storageKey, next);
    listeners.forEach((listener) => listener());
  }

  function useStoredValue(): readonly [T, (next: T) => void] {
    const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    const setValue = useCallback((next: T) => commit(next), []);
    return [value, setValue] as const;
  }

  return { storageKey, useStoredValue, getSnapshot, getServerSnapshot, commit };
}
