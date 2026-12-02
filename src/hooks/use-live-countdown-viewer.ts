"use client";

import { useEffect, useRef, useState } from "react";
import {
  LIVE_SHARE_POLL_INTERVAL_MS,
  measureClockOffset,
  pickClockOffset,
  type ClockOffsetSample,
} from "@/lib/live-share/live-countdown";
import { parseLiveShareSnapshot, type LiveShareSnapshot } from "@/lib/live-share/live-share-record";

export type LiveCountdownViewerState =
  | { kind: "loading" }
  | { kind: "not-found" }
  /** The owner confirmed Stop sharing. */
  | { kind: "stopped" }
  | { kind: "error" }
  | {
      kind: "ready";
      /** Countdown/long-break or stopwatch — the viewer renders by `snapshot.timerType`. */
      snapshot: LiveShareSnapshot;
      /** Server clock − this device's clock. */
      clockOffsetMs: number;
      /** True when the most recent poll failed (showing the last known state). */
      stale: boolean;
    };

/**
 * Read-only viewer: polls the public snapshot while the page is visible
 * (and immediately on becoming visible again / coming back online). The
 * countdown itself is rendered locally from the snapshot's `endsAt`, so
 * polling only has to pick up *changes* — and a viewer refreshed after
 * the originating tab has closed still shows the correct time, since
 * `endsAt` lives on the server.
 */
export function useLiveCountdownViewer(id: string): LiveCountdownViewerState {
  const [state, setState] = useState<LiveCountdownViewerState>({ kind: "loading" });
  const offsetRef = useRef<ClockOffsetSample | null>(null);

  useEffect(() => {
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;

    const scheduleNext = () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      if (!disposed && document.visibilityState === "visible") {
        timer = setTimeout(() => void poll(), LIVE_SHARE_POLL_INTERVAL_MS);
      }
    };

    async function poll() {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      controller?.abort();
      const current = new AbortController();
      controller = current;

      const startedAt = Date.now();
      try {
        const response = await fetch(`/api/live/countdown/${encodeURIComponent(id)}`, {
          cache: "no-store",
          signal: current.signal,
        });
        const receivedAt = Date.now();
        if (disposed) return;

        // Both are final, so polling stops: 410 is a confirmed owner stop,
        // 404 an unknown or expired link.
        if (response.status === 410) {
          setState({ kind: "stopped" });
          return;
        }
        if (response.status === 404) {
          setState({ kind: "not-found" });
          return;
        }
        if (!response.ok) throw new Error(`HTTP ${response.status}`);

        const parsed = parseLiveShareSnapshot(await response.json());
        if (!parsed.ok) throw new Error(parsed.error);

        offsetRef.current = pickClockOffset(
          offsetRef.current,
          measureClockOffset(parsed.value.serverNow, startedAt, receivedAt),
        );
        const clockOffsetMs = offsetRef.current.offsetMs;
        setState({ kind: "ready", snapshot: parsed.value, clockOffsetMs, stale: false });
      } catch {
        if (disposed || current.signal.aborted) return;
        setState((previous) => (previous.kind === "ready" ? { ...previous, stale: true } : { kind: "error" }));
      }
      scheduleNext();
    }

    const refreshNow = () => {
      if (document.visibilityState === "visible") void poll();
      else if (timer !== null) {
        clearTimeout(timer);
        timer = null;
      }
    };

    void poll();
    document.addEventListener("visibilitychange", refreshNow);
    window.addEventListener("online", refreshNow);

    return () => {
      disposed = true;
      if (timer !== null) clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", refreshNow);
      window.removeEventListener("online", refreshNow);
    };
  }, [id]);

  return state;
}
