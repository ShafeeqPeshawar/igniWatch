"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy, Radio, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { LiveShareStatus } from "@/hooks/use-live-countdown-share";

type LiveSharePanelProps = {
  /** Whether the countdown is in a state worth sharing (running or paused). */
  canShare: boolean;
  status: LiveShareStatus;
  url: string | null;
  error: string | null;
  syncFailing: boolean;
  onShare: () => void;
  onStopSharing: () => void;
};

/**
 * "Share live timer" — the entry point (a quiet secondary action under
 * the controls) and, once shared, a compact panel with the read-only
 * link, Copy, and Stop sharing. All timer controls stay on this device;
 * the link only ever grants a read-only view.
 */
export function LiveSharePanel({
  canShare,
  status,
  url,
  error,
  syncFailing,
  onShare,
  onStopSharing,
}: LiveSharePanelProps) {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimerRef.current !== null) clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    if (url === null) return;
    let ok = false;
    try {
      // Requires a secure context (HTTPS or localhost).
      await navigator.clipboard.writeText(url);
      ok = true;
    } catch {
      // Fallback for insecure contexts (e.g. a LAN IP over plain HTTP):
      // select the text so the user can copy it manually.
      inputRef.current?.focus();
      inputRef.current?.select();
    }
    if (!ok) return;
    setCopied(true);
    if (copiedTimerRef.current !== null) clearTimeout(copiedTimerRef.current);
    copiedTimerRef.current = setTimeout(() => setCopied(false), 2000);
  };

  if (status === "active" && url !== null) {
    return (
      <div className="mt-8 w-full max-w-md rounded-2xl border border-border bg-surface p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm font-medium text-foreground">
            <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
            </span>
            Live link active
          </p>
          <button
            type="button"
            onClick={onStopSharing}
            className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-foreground-muted transition-colors duration-150 hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
            Stop sharing
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <label htmlFor="live-share-url" className="sr-only">
            Live timer link
          </label>
          <input
            ref={inputRef}
            id="live-share-url"
            type="text"
            readOnly
            value={url}
            onFocus={(event) => event.currentTarget.select()}
            className="h-11 min-w-0 flex-1 rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground-muted outline-none focus-visible:border-accent/60"
          />
          <Button variant="secondary" onClick={handleCopy} className="shrink-0">
            {copied ? (
              <Check className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Copy className="h-4 w-4" aria-hidden="true" />
            )}
            {copied ? "Copied" : "Copy link"}
          </Button>
        </div>

        <p className="mt-3 text-xs text-foreground-muted" role="status" aria-live="polite">
          {syncFailing
            ? "Can't reach the server — viewers may be out of date. Retrying…"
            : "Anyone with this link can watch, but only you can control the timer."}
        </p>
      </div>
    );
  }

  if (!canShare) {
    return status === "ended" ? (
      <p className="mt-6 text-xs text-foreground-muted">The live link has expired.</p>
    ) : null;
  }

  return (
    <div className="mt-6 flex flex-col items-center gap-2">
      <Button variant="ghost" onClick={onShare} disabled={status === "creating"} className="rounded-full">
        <Radio className="h-4 w-4" aria-hidden="true" />
        {status === "creating" ? "Creating link…" : "Share live timer"}
      </Button>
      {error !== null && (
        <p className="text-xs text-foreground-muted" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
