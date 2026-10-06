"use client";

import { useEffect } from "react";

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
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;

    navigator.serviceWorker.register("/sw.js");
  }, []);

  return null;
}
