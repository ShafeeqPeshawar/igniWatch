"use client";

import { Button } from "@/components/ui/button";
import type { ServiceWorkerUpdateStatus } from "@/lib/pwa/service-worker-update";

const COPY: Record<Exclude<ServiceWorkerUpdateStatus, "none">, { message: string; action: string }> = {
  "update-waiting": { message: "Update available", action: "Reload" },
  "activated-elsewhere": { message: "A newer version is ready", action: "Refresh" },
};

/**
 * Phase 9F — the approved "Update available — Reload" notification,
 * rendered only while `useServiceWorkerUpdate`'s status is anything other
 * than "none" (see `ServiceWorkerRegistration`, its sole mount point).
 * `role="status"`/`aria-live="polite"`, matching this app's existing
 * discrete-announcement convention — never `role="alert"`, which stays
 * reserved for the genuinely urgent Alarm ringing surface. No focus trap,
 * no backdrop, no auto-dismiss: a small, bottom-anchored panel the rest
 * of the page stays fully usable around, consistent with "avoid
 * intrusive popups." `onActivate` is wired straight to the controller's
 * own `activate()` — the only thing that can ever trigger a reload, and
 * only because this specific button was clicked.
 *
 * The "activated-elsewhere" copy exists for Phase 9F's multi-tab
 * safety requirement: a *different* tab's own confirmed update changes
 * this tab's controller too (`clients.claim()`), but this tab must not
 * reload on that basis — it shows this distinct, still user-actioned
 * prompt instead (see `lib/pwa/service-worker-update.ts`).
 */
export function UpdateBanner({
  status,
  onActivate,
}: {
  status: Exclude<ServiceWorkerUpdateStatus, "none">;
  onActivate: () => void;
}) {
  const copy = COPY[status];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed left-1/2 bottom-4 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 animate-[completion-in_400ms_ease-out] rounded-lg border border-border bg-surface p-3 shadow-md"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-foreground">{copy.message}</span>
        <Button variant="secondary" className="h-9 px-4 text-sm" onClick={onActivate}>
          {copy.action}
        </Button>
      </div>
    </div>
  );
}
