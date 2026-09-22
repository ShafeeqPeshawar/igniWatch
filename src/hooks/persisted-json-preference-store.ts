"use client";

import { useCallback, useSyncExternalStore } from "react";
import { safeGetItem, safeSetItem } from "@/lib/storage/local-storage";

/**
 * The same hydration-safe `useSyncExternalStore` architecture as
 * `persisted-preference-store.ts`, adapted for a structured,
 * JSON-serializable value rather than a plain string. Phase 6F2 needs
 * this for Stopwatch workspace geometry (`{ geometry, locked }`), which
 * `createPersistedPreferenceStore`'s `T extends string` constraint can't
 * express without either JSON-encoding the value into a string outside
 * the factory (pushing the parsing/validation problem onto every caller)
 * or weakening that factory's own simple, already-proven, already-shipped
 * contract for four existing preferences that never needed this. A
 * second, small, purpose-built factory is the smaller, safer change —
 * `persisted-preference-store.ts` itself is untouched.
 *
 * `getServerSnapshot` always returns the fixed `defaultValue`,
 * unconditionally — server render and the client's first/hydrating
 * render match by construction, exactly like every Phase 6E preference.
 * `getSnapshot` lazily parses and module-caches the real stored value on
 * first real read: `localStorage` is read once, `JSON.parse`d inside a
 * try/catch (a malformed or non-JSON string is treated exactly like a
 * missing one), and the result — valid JSON or not — is handed to the
 * caller-supplied `resolve` function, which is responsible for
 * validating the *shape* of that parsed value and falling back to
 * `defaultValue` for anything that isn't genuinely well-formed (see
 * `resolveStoredWorkspaceState` in lib/workspace/workspace-geometry.ts).
 * Restoration only ever *reads*: nothing here calls `safeSetItem` except
 * `commit`, wired only to explicit user interaction (the Digital Focus
 * Workspace's `onWorkspaceChange`, called once per drag/resize gesture
 * on `pointerup`/`pointercancel` — see `components/workspace/workspace-widget.tsx`).
 *
 * Each call to this factory creates its own independent closure, exactly
 * like `createPersistedPreferenceStore` — independence between, for
 * example, a Digital and an Analog workspace store is structural, not
 * conventional.
 */
export function createPersistedJsonPreferenceStore<T>(
  storageKey: string,
  resolve: (raw: unknown) => T,
  defaultValue: T,
) {
  const listeners = new Set<() => void>();
  let cached: T | null = null;

  function readStored(): T {
    const raw = safeGetItem(storageKey);
    if (raw === null) return resolve(null);
    try {
      return resolve(JSON.parse(raw));
    } catch {
      // Malformed JSON — treated exactly like "nothing stored".
      return resolve(null);
    }
  }

  function getSnapshot(): T {
    if (cached === null) {
      cached = readStored();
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
    try {
      safeSetItem(storageKey, JSON.stringify(next));
    } catch {
      // Non-serializable value (shouldn't occur for plain geometry data)
      // or storage unavailable (already handled inside safeSetItem) —
      // either way, the in-memory cache above still reflects the write
      // for the remainder of this session.
    }
    listeners.forEach((listener) => listener());
  }

  function useStoredValue(): readonly [T, (next: T) => void] {
    const value = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
    const setValue = useCallback((next: T) => commit(next), []);
    return [value, setValue] as const;
  }

  return { storageKey, useStoredValue, getSnapshot, getServerSnapshot, commit };
}
