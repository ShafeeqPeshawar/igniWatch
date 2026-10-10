"use client";

import { useEffect, useState } from "react";
import { useServiceWorkerUpdate } from "@/hooks/use-service-worker-update";
import { UpdateBanner } from "./update-banner";

/**
 * Phase 9C — registers igniWatch's single first-party Service Worker
 * (`public/sw.js`). Mounted exactly once, root-level, outside
 * `{children}` — the same "always-live, app-wide singleton setup" shape
 * `AlarmRuntimeHost` already established, for the same reason: this must
 * run exactly once for the whole application, not per-route.
 *
 * Production only. Next's dev server (Turbopack, fast refresh) serves
 * rapidly-changing content; a Service Worker caching any of it would
 * only make local development confusing to debug (stale JS/CSS
 * surviving a save, a cached navigation masking a real change) for no
 * benefit, since a dev server isn't even running the production asset
 * pipeline there's anything meaningful to validate offline-wise against.
 * `process.env.NODE_ENV` is Next's own existing, already-inlined
 * build-time constant — no new env var or build flag introduced.
 *
 * Registration only: no Notification permission requested, no Push
 * subscription created, no Background Sync registered.
 *
 * Phase 9F adds update-lifecycle detection on top of the unchanged
 * registration call: once `register()` resolves, the resulting
 * `ServiceWorkerRegistration` is handed to `useServiceWorkerUpdate` (all
 * decision logic lives in `lib/pwa/service-worker-update.ts`, unit-tested
 * there), and `UpdateBanner` renders only while that hook reports
 * anything other than `"none"`. No `skipWaiting()` call exists anywhere
 * in this file or in `public/sw.js`'s `install`/`activate` handlers —
 * activation is exclusively message-triggered, from the banner's own
 * explicit "Reload"/"Refresh" click.
 */
export function ServiceWorkerRegistration() {
  const [registration, setRegistration] = useState<ServiceWorkerRegistration | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    let cancelled = false;
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      if (!cancelled) setRegistration(reg);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  const { status, activate } = useServiceWorkerUpdate(registration);

  if (status === "none") return null;
  return <UpdateBanner status={status} onActivate={activate} />;
}
