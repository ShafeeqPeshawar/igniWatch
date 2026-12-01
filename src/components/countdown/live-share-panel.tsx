"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Loader2, Radio, ScanLine, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { QrCodeImage } from "@/components/live-share/qr-code-image";
import type { LiveShareStatus, LiveShareStopState } from "@/hooks/use-live-countdown-share";
type LiveSharePanelProps = {
  /** Whether the timer is in a state worth sharing (Countdown: running/paused; Pomodoro: a running/paused long break). */
  canShare: boolean;
  status: LiveShareStatus;
  url: string | null;
  error: string | null;
  syncFailing: boolean;
  /** Progress of the owner's Stop sharing request. */
  stopState: LiveShareStopState;
  onShare: () => void;
  onStopSharing: () => void;
};

/**
 * The live-share UI shared by Countdown and Pomodoro: the "Share live
 * timer" entry point and, once shared, a panel with a locally generated
 * QR code, the read-only link, Copy link, and Stop sharing.
 *
 * Stop sharing waits for the server (see useLiveCountdownShare): while
 * the request is pending the button reads "Stopping sharing…" and ignores
 * further clicks/key presses (aria-disabled rather than `disabled`, so
 * keyboard focus isn't dropped mid-request); on failure the panel stays,
 * with an error, and the button can be used again; only on success do the
 * QR code and link disappear and "Sharing stopped" appear in a status
 * message outside the panel. All timer controls stay on this device; the
 * link only ever grants a read-only view.
 */
export function LiveSharePanel({
  canShare,
  status,
  url,
  error,
  syncFailing,
  stopState,
  onShare,
  onStopSharing,
}: LiveSharePanelProps) {
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const shareEntryRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const copiedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (copiedTimerRef.current !== null) clearTimeout(copiedTimerRef.current);
    },
    [],
  );

  // The Stop sharing button unmounts on success; if it had focus, focus
  // would fall to <body>. Move it somewhere sensible instead — the Share
  // button when sharing is offered again, otherwise the status message.
  // Never steals focus from anything else the user has moved to.
  useEffect(() => {
    if (status !== "stopped") return;
    const focused = document.activeElement;
    if (focused !== null && focused !== document.body) return;
    (shareEntryRef.current?.querySelector("button") ?? statusRef.current)?.focus();
  }, [status]);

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

  const isStopping = stopState === "stopping";
  const handleStop = () => {
    if (isStopping) return; // the hook also guards against duplicates
    onStopSharing();
  };

  let content: ReactNode = null;

  if (status === "active" && url !== null) {
    content = (
      <div className="mt-8 w-full max-w-md rounded-2xl border border-border bg-surface p-4 shadow-sm">
        <p className="flex items-center gap-2 text-sm font-medium text-foreground">
          <span className="relative flex h-2.5 w-2.5" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-accent" />
          </span>
          Live link active
        </p>

        {/* QR + link. Stacked and centred on phones; side by side from
            `sm:`. The QR encodes the exact same `url` string the input
            shows and Copy link copies — one source, so they can't drift. */}
        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-center">
          {/* Always a white tile (see QrCodeImage) — in dark mode too. */}
          <div className="shrink-0 overflow-hidden rounded-xl border border-border bg-white p-1">
            <QrCodeImage value={url} label="QR code for the live timer link" className="block h-40 w-40" />
          </div>

          <div className="flex w-full min-w-0 flex-1 flex-col gap-2">
            <p className="flex items-center justify-center gap-1.5 text-sm font-medium text-foreground sm:justify-start">
              <ScanLine className="h-4 w-4 text-foreground-muted" aria-hidden="true" />
              Scan to watch on your phone
            </p>
            <div className="flex items-center gap-2 sm:flex-col sm:items-stretch">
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
                className="h-11 min-w-0 flex-1 rounded-md border border-border bg-background px-3 font-mono text-xs text-foreground-muted outline-none focus-visible:border-accent/60 sm:flex-none"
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
          </div>
        </div>

        <div className="mt-4 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-foreground-muted" role="status" aria-live="polite">
            {syncFailing
              ? "Can't reach the server — viewers may be out of date. Retrying…"
              : "Anyone with this link can watch, but only you can control the timer."}
          </p>
          <Button
            type="button"
            variant="secondary"
            onClick={handleStop}
            aria-disabled={isStopping ? "true" : undefined}
            aria-busy={isStopping ? "true" : undefined}
            className={`w-full shrink-0 sm:w-auto ${isStopping ? "cursor-wait opacity-60" : ""}`}
          >
            {isStopping ? (
              <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden="true" />
            ) : (
              <X className="h-4 w-4" aria-hidden="true" />
            )}
            {isStopping ? "Stopping sharing…" : "Stop sharing"}
          </Button>
        </div>

        {stopState === "failed" && (
          <p className="mt-3 text-xs font-medium text-foreground" role="alert">
            Couldn’t confirm that sharing stopped. Try again.
          </p>
        )}
      </div>
    );
  } else if (canShare) {
    content = (
      <div ref={shareEntryRef} className="mt-6 flex flex-col items-center gap-2">
        <Button
          variant="ghost"
          onClick={onShare}
          disabled={status === "creating"}
          className="rounded-full"
        >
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
  } else if (status === "ended") {
    content = <p className="mt-6 text-xs text-foreground-muted">The live link has expired.</p>;
  }

  // `data-keyboard-shortcuts="off"` (see lib/dom/is-shortcut-exempt-target.ts):
  // the timer page's global single-key shortcuts (Space = Start/Pause) skip key presses that start in here,
  // so Space and Enter press the focused sharing button — Space on "Stop
  // sharing" stops sharing, it doesn't pause the timer. `contents` keeps
  // this wrapper out of the layout.
  return (
    <div data-keyboard-shortcuts="off" className="contents">
      {content}
      {/* Outside the panel, and always mounted so screen readers announce
          the change. Empty (and visually hidden) until a stop succeeds. */}
      <p
        ref={statusRef}
        tabIndex={-1}
        role="status"
        aria-live="polite"
        className={status === "stopped" ? "mt-3 text-sm font-medium text-foreground outline-none" : "sr-only"}
      >
        {status === "stopped" ? "Sharing stopped" : ""}
      </p>
    </div>
  );
}
