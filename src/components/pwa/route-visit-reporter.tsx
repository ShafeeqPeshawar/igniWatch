"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { ROUTE_VISITED_MESSAGE_TYPE } from "@/lib/pwa/service-worker-policy";

/**
 * Phase 9D — reports a genuinely-rendered route to the active Service
 * Worker so it can extend "visited once -> offline available" to routes
 * reached via Next.js App Router's own default in-app `<Link>`
 * navigation, which never issues the kind of top-level, `mode:
 * "navigate"` request `networkFirstThenCache` otherwise relies on (see
 * docs/ARCHITECTURE.md, "Phase 9D"). `usePathname()` only ever fires for
 * a route that has actually mounted — a merely-prefetched link never
 * renders its destination page, so prefetching can never trigger this
 * effect, by construction, with no RSC-header inspection or other
 * Next.js-internal detection needed anywhere in this component.
 *
 * Mounted once, root-level, independent of `ServiceWorkerRegistration` —
 * this component only ever messages whichever Service Worker is already
 * controlling the page; it never registers one itself, requests any
 * permission, or renders anything.
 */
export function RouteVisitReporter() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const controller = navigator.serviceWorker.controller;
    if (!controller) return;

    controller.postMessage({ type: ROUTE_VISITED_MESSAGE_TYPE, pathname });
  }, [pathname]);

  return null;
}
