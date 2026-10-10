"use client";

import { useSyncExternalStore } from "react";
import { createOnlineStatusController, type OnlineStatusSnapshot } from "@/lib/pwa/online-status";

const SERVER_SNAPSHOT: OnlineStatusSnapshot = { isOnline: true, announcement: "" };

let liveController: ReturnType<typeof createOnlineStatusController> | null = null;

function getLiveController() {
  if (typeof window === "undefined" || typeof navigator === "undefined") return null;
  if (!liveController) liveController = createOnlineStatusController(window, navigator.onLine);
  return liveController;
}

function subscribeLiveStatus(onStoreChange: () => void) {
  const controller = getLiveController();
  if (!controller) return () => {};
  return controller.subscribe(onStoreChange);
}

function getLiveSnapshot(): OnlineStatusSnapshot {
  return getLiveController()?.getSnapshot() ?? SERVER_SNAPSHOT;
}

function getServerSnapshot(): OnlineStatusSnapshot {
  return SERVER_SNAPSHOT;
}

/**
 * Phase 9F. Mirrors `use-ambient-sound.ts`'s module-level-singleton +
 * `useSyncExternalStore` shape exactly, which is also what keeps this
 * hook correct rather than fighting React: there is no manual
 * `setState` call anywhere here, synchronous or otherwise — React itself
 * calls `getLiveSnapshot`/`getServerSnapshot` for both the initial read
 * and every subscription notification. SSR-safe by construction, not by
 * special-casing: the server snapshot and the client's very first
 * snapshot are the identical `{ isOnline: true, announcement: "" }`
 * value (the quiet, no-badge default) — only a real `online`/`offline`
 * event, via `createOnlineStatusController`'s own tested transition
 * logic, ever produces a different one.
 */
export function useOnlineStatus(): OnlineStatusSnapshot {
  return useSyncExternalStore(subscribeLiveStatus, getLiveSnapshot, getServerSnapshot);
}
