"use client";

import { useCallback, useEffect, useState } from "react";
import {
  requestNotificationPermissionOnce,
  resolveNotificationCapability,
  type NotificationCapabilityState,
} from "@/lib/notifications/notification-capability";

/**
 * Phase 7D.2 — the React-facing capability/permission hook, built on the
 * pure `notification-capability.ts` module. Intended for `AlarmFormDialog`'s
 * per-alarm notify toggle now, and reusable unmodified by any future
 * notification-related UI (e.g. a Reminder form) without rewriting.
 *
 * **No `useSyncExternalStore`, deliberately.** There is no reliable,
 * portable browser event for "Notification permission changed" to
 * subscribe to (verified — none exists across browsers), so a `subscribe`
 * function here would be a non-functional, misleading stand-in for real
 * reactivity. There is also no real hydration risk to guard against:
 * `AlarmFormDialog` (this hook's only consumer) is conditionally rendered
 * only in direct response to a user click (Add Alarm / Edit) and is never
 * part of the app's initial SSR/hydration output — by the time this hook
 * ever runs, the page has already fully hydrated. A plain lazy
 * `useState(() => resolveNotificationCapability())` is therefore both
 * simpler and equally correct.
 *
 * **Refresh strategy — `visibilitychange` only, no polling.** Permission
 * can change through the browser's own site-settings UI while the page
 * stays open (e.g. the user alt-tabs to change it and returns) — with no
 * portable change event available, the smallest robust MVP is a fresh
 * capability read on `visibilitychange`, the same lifecycle event this
 * codebase already relies on elsewhere (`wallClockStore`'s own
 * visibility-based correction) — never an interval or polling loop.
 */
export function useNotificationCapability() {
  const [capability, setCapability] = useState<NotificationCapabilityState>(() => resolveNotificationCapability());
  const [isRequesting, setIsRequesting] = useState(false);

  useEffect(() => {
    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        setCapability(resolveNotificationCapability());
      }
    }
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, []);

  /**
   * The caller (a click handler) must only invoke this from an explicit
   * user gesture — this hook does not enforce that itself, matching
   * `primeAlarmAudio`'s own trust-the-caller precedent. The actual
   * duplicate-concurrent-request guard lives in `requestNotificationPermissionOnce`
   * (pure, tested independently of React); `isRequesting` here exists
   * separately, only to drive the UI's busy/disabled presentation.
   */
  const requestPermission = useCallback(async (): Promise<NotificationCapabilityState> => {
    setIsRequesting(true);
    try {
      const result = await requestNotificationPermissionOnce();
      setCapability(result);
      return result;
    } finally {
      setIsRequesting(false);
    }
  }, []);

  return { capability, isRequesting, requestPermission };
}
