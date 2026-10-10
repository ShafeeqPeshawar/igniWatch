"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  createServiceWorkerUpdateController,
  type ServiceWorkerUpdateController,
  type ServiceWorkerUpdateStatus,
} from "@/lib/pwa/service-worker-update";

type ControllerSlot = {
  registration: ServiceWorkerRegistration | null;
  controller: ServiceWorkerUpdateController | null;
};

/**
 * Phase 9F. Thin React wiring around `createServiceWorkerUpdateController`
 * — all update-lifecycle decision logic lives in that pure, unit-tested
 * module. `registration` is `null` until `ServiceWorkerRegistration`
 * itself finishes registering (or forever, outside production); the
 * controller for a given registration is constructed at most once (a
 * `useRef`-cached slot, keyed by registration identity) and reused
 * across renders. If the registration identity ever changes, the old
 * controller instance is `dispose()`d before being discarded.
 *
 * Uses `useSyncExternalStore`, the same shape `use-online-status.ts` and
 * `use-ambient-sound.ts` already use — not a plain `useState` +
 * `useEffect`, because that shape requires a manual `setState` call
 * immediately after construction to capture the *initial* snapshot,
 * which is exactly the `react-hooks/set-state-in-effect` anti-pattern
 * (calling a state setter synchronously inside an effect body, not from
 * a callback responding to an external event). `useSyncExternalStore`
 * has React itself call `getSnapshot` for both the initial read and
 * every subscription notification, so no such call ever exists here.
 */
export function useServiceWorkerUpdate(registration: ServiceWorkerRegistration | null): {
  status: ServiceWorkerUpdateStatus;
  activate: () => void;
} {
  const slotRef = useRef<ControllerSlot>({ registration: null, controller: null });

  function ensureController(): ServiceWorkerUpdateController | null {
    if (!registration || typeof navigator === "undefined" || !navigator.serviceWorker) return null;
    if (slotRef.current.registration !== registration) {
      slotRef.current.controller?.dispose();
      slotRef.current = {
        registration,
        controller: createServiceWorkerUpdateController(
          registration,
          navigator.serviceWorker,
          () => window.location.reload(),
          () => navigator.serviceWorker.getRegistration(),
        ),
      };
    }
    return slotRef.current.controller;
  }

  const status = useSyncExternalStore(
    (onStoreChange) => {
      const controller = ensureController();
      return controller ? controller.subscribe(onStoreChange) : () => {};
    },
    (): ServiceWorkerUpdateStatus => ensureController()?.getSnapshot() ?? "none",
    (): ServiceWorkerUpdateStatus => "none",
  );

  // Phase 9F — re-verifies the registration still exists whenever the
  // tab becomes visible again. Not a recurring poll: this only ever
  // runs on a genuine, infrequent, user-driven signal (returning to the
  // tab), the same `visibilitychange`-based re-sync pattern already
  // established elsewhere in this app for correcting drifted state (see
  // docs/PERFORMANCE.md). Needed because unregistering a Service Worker
  // while this page stays open and controlled never fires any event
  // this controller can observe (confirmed by direct human browser
  // testing) — the only way to detect it is to actively ask. Reads
  // `slotRef.current` directly rather than calling `ensureController()`
  // again, so this effect never needs `registration` in its own
  // dependency array — the listener always sees whichever controller is
  // currently live at the moment it actually fires, not a closure
  // captured at effect-setup time.
  useEffect(() => {
    if (typeof document === "undefined" || typeof navigator === "undefined" || !navigator.serviceWorker) return;

    let cancelled = false;

    function checkRegistrationStillExists() {
      if (document.visibilityState !== "visible") return;
      navigator.serviceWorker.getRegistration().then((liveRegistration) => {
        if (cancelled || liveRegistration) return;
        slotRef.current.controller?.handleRegistrationMissing();
      });
    }

    document.addEventListener("visibilitychange", checkRegistrationStillExists);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", checkRegistrationStillExists);
    };
  }, []);

  return {
    status,
    activate: () => ensureController()?.activate(),
  };
}
