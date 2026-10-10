"use client";

import { useOnlineStatus } from "@/hooks/use-online-status";

/**
 * Phase 9F — the approved "small visible badge" offline indicator.
 * Mounted in `SiteHeader`, next to the theme toggle. Stays visually
 * silent in the normal (online) case, consistent with this app's
 * existing "no badge for the unremarkable state" convention (e.g. World
 * Clock's "Today" row — see docs/UI-UX.md). The `role="status"`
 * announcement region is always mounted and visually hidden; its text
 * changes only on a genuine transition, never on first paint, which is
 * what makes it reliably announced by assistive tech — a live region's
 * content *changing* is announced, while one that appears already
 * populated often is not. `navigator.onLine` does not guarantee real
 * internet reachability (see `lib/pwa/online-status.ts`) — this stays a
 * purely informational badge; nothing in the app gates behind it.
 */
export function OfflineIndicator() {
  const { isOnline, announcement } = useOnlineStatus();

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
      {!isOnline && (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-medium text-foreground-muted">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-foreground-muted" aria-hidden="true" />
          Offline
        </span>
      )}
    </>
  );
}
