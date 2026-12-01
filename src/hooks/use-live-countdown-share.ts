"use client";

import { useCallback, useEffect, useState } from "react";
import type { CountdownStatus } from "@/lib/timing/countdown";
import type { LiveTimerType } from "@/lib/live-share/live-countdown";

/**
 * Owner side of live Countdown sharing. Lives alongside `useCountdown`
 * in CountdownApp: creating a share returns a public id (the link) and a
 * secret owner token that never leaves this tab's memory. Every
 * subsequent countdown state change (pause/resume/reset/restart/complete)
 * is pushed to the server with an increasing revision.
 *
 * Only *changes* are sent — never a per-second heartbeat. A running
 * countdown is sent as "remaining ms right now" and the server pins it
 * to an `endsAt` on its own clock, so it keeps running (and completes)
 * on the server's timeline even after this tab closes.
 *
 * The token is deliberately not persisted: the countdown itself isn't
 * persisted across a reload either (useCountdown keeps it in memory), so
 * a reloaded tab has nothing to keep in sync. The share then continues
 * on its own until it finishes and expires.
 */

export type CountdownSyncInput = {
  status: CountdownStatus;
  durationMs: number;
  /** Local-clock deadline while running. */
  targetEndAt: number | null;
  /** Authoritative only when not running. */
  remainingMs: number;
  /** With status "completed": the owner ended it before its deadline. */
  endedEarly?: boolean;
};

type ActiveShare = { id: string; ownerToken: string; url: string };

/** "stopped" = the owner's Stop sharing succeeded (shown as "Sharing stopped"); "ended" = expired/removed on its own. */
export type LiveShareStatus = "idle" | "creating" | "active" | "ended" | "stopped";

export type LiveShareStopState = "idle" | "stopping" | "failed";

const RETRY_DELAY_MS = 4000;

function toWirePayload(input: CountdownSyncInput, now: number) {
  const durationMs = Math.round(input.durationMs);
  let remainingMs: number;
  if (input.status === "running" && input.targetEndAt !== null) {
    remainingMs = Math.max(0, Math.round(input.targetEndAt - now));
  } else if (input.status === "completed") {
    remainingMs = 0;
  } else {
    remainingMs = Math.round(input.remainingMs);
  }
  return {
    status: input.status,
    durationMs,
    remainingMs: Math.min(remainingMs, durationMs),
    endedEarly: input.status === "completed" && input.endedEarly === true,
  };
}

/**
 * The network side, kept outside React: one request in flight at a time,
 * always sending the *latest* state (never a queued backlog), retrying
 * after a failure, with a strictly increasing revision so the server can
 * drop anything that arrives out of order.
 */
function createSyncer(callbacks: {
  onFailingChange: (failing: boolean) => void;
  onEnded: () => void;
  onStopped: () => void;
}) {
  let active: ActiveShare | null = null;
  let latest: CountdownSyncInput | null = null;
  let revision = 1;
  let inFlight = false;
  let dirty = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  // True between unmount and (Strict Mode / Fast Refresh) remount: no
  // retries are scheduled for a component that's gone.
  let detached = false;
  // True while the owner's Stop sharing request is pending: an update that
  // races it and gets a 404 must not report "ended/expired" — the stop
  // request's own outcome decides what the owner sees.
  let stopping = false;
  // True once the owner has asked to stop, even if that request's response
  // was lost: a later 404 then means "the stop went through" — reported as
  // stopped, not as an expired link.
  let stopRequested = false;

  function clearRetry() {
    if (retryTimer !== null) clearTimeout(retryTimer);
    retryTimer = null;
  }

  async function flush(): Promise<void> {
    const share = active;
    if (share === null || latest === null) return;
    if (inFlight) {
      dirty = true;
      return;
    }
    clearRetry();
    inFlight = true;
    dirty = false;
    revision += 1;

    try {
      const response = await fetch(`/api/live/countdown/${share.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${share.ownerToken}` },
        body: JSON.stringify({ ...toWirePayload(latest, Date.now()), revision }),
        cache: "no-store",
      });
      if (active !== share) return;
      if (response.status === 404 || response.status === 403 || response.status === 401) {
        if (stopping) return;
        // Expired or deleted — nothing left to keep in sync.
        active = null;
        if (stopRequested) callbacks.onStopped();
        else callbacks.onEnded();
        return;
      }
      // 409 = a newer revision already landed; not an error.
      if (!response.ok && response.status !== 409) throw new Error(`HTTP ${response.status}`);
      callbacks.onFailingChange(false);
    } catch {
      if (active !== share || detached) return;
      callbacks.onFailingChange(true);
      retryTimer = setTimeout(() => void flush(), RETRY_DELAY_MS);
    } finally {
      inFlight = false;
      if (dirty && active !== null) void flush();
    }
  }

  return {
    setLatest(input: CountdownSyncInput) {
      latest = input;
    },
    getLatest() {
      return latest;
    },
    activate(share: ActiveShare, initialRevision: number) {
      active = share;
      revision = initialRevision;
    },
    getActive() {
      return active;
    },
    deactivate() {
      active = null;
      dirty = false;
      stopping = false;
      stopRequested = false;
      clearRetry();
    },
    setStopping(value: boolean) {
      stopping = value;
      if (value) stopRequested = true;
    },
    isStopping() {
      return stopping;
    },
    flush,
    attach() {
      detached = false;
    },
    detach() {
      detached = true;
      clearRetry();
    },
  };
}

/**
 * `timerType` "long-break" (Pomodoro) shares the same server-clock
 * countdown; the server treats it as terminal once it has ended.
 */
export function useLiveCountdownShare(
  countdown: CountdownSyncInput,
  { timerType = "countdown" }: { timerType?: LiveTimerType } = {},
) {
  const [status, setStatus] = useState<LiveShareStatus>("idle");
  const [share, setShare] = useState<ActiveShare | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncFailing, setSyncFailing] = useState(false);
  const [stopState, setStopState] = useState<LiveShareStopState>("idle");

  const [syncer] = useState(() =>
    createSyncer({
      onFailingChange: setSyncFailing,
      onEnded: () => {
        setShare(null);
        setSyncFailing(false);
        setStopState("idle");
        setStatus("ended");
      },
      onStopped: () => {
        setShare(null);
        setSyncFailing(false);
        setError(null);
        setStopState("idle");
        setStatus("stopped");
      },
    }),
  );

  // Stable-per-state values: while running, only the deadline matters (it
  // doesn't change frame to frame); otherwise the frozen remaining time.
  const syncStatus = countdown.status;
  const syncDurationMs = countdown.durationMs;
  const syncTargetEndAt = countdown.status === "running" ? countdown.targetEndAt : null;
  const syncRemainingMs = countdown.status === "running" ? null : countdown.remainingMs;
  const syncEndedEarly = countdown.endedEarly === true;

  // Pushes every meaningful countdown change while a share is active.
  // Also runs once right after creation — harmless (one extra revision)
  // and it covers any change made while the create request was in flight.
  const shareId = share?.id ?? null;
  useEffect(() => {
    syncer.setLatest({
      status: syncStatus,
      durationMs: syncDurationMs,
      targetEndAt: syncTargetEndAt,
      remainingMs: syncRemainingMs ?? 0,
      endedEarly: syncEndedEarly,
    });
    if (shareId !== null) void syncer.flush();
  }, [syncer, shareId, syncStatus, syncDurationMs, syncTargetEndAt, syncRemainingMs, syncEndedEarly]);

  useEffect(() => {
    syncer.attach();
    return () => syncer.detach();
  }, [syncer]);

  const startSharing = useCallback(async () => {
    const latest = syncer.getLatest();
    if (syncer.getActive() !== null || latest === null) return;
    setStatus("creating");
    setError(null);
    setStopState("idle");
    try {
      const response = await fetch("/api/live/countdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...toWirePayload(latest, Date.now()), timerType }),
        cache: "no-store",
      });
      if (response.status === 429) {
        setStatus("idle");
        setError("You've created several live links recently. Please wait a few minutes and try again.");
        return;
      }
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = (await response.json()) as { id?: unknown; ownerToken?: unknown; revision?: unknown };
      if (typeof data.id !== "string" || typeof data.ownerToken !== "string") throw new Error("Unexpected response");
      const active: ActiveShare = {
        id: data.id,
        ownerToken: data.ownerToken,
        url: `${window.location.origin}/live/countdown/${data.id}`,
      };
      syncer.activate(active, typeof data.revision === "number" ? data.revision : 1);
      setShare(active);
      setStatus("active");
    } catch {
      setStatus("idle");
      setError("Couldn't create a live link. Check your connection and try again.");
    }
  }, [syncer, timerType]);

  // Stop sharing waits for the server. Until the DELETE succeeds the share
  // stays active — link, QR code and syncing included — so the panel never
  // claims a link is dead while viewers can still open it. On failure the
  // panel stays and the owner can retry. `syncer.isStopping()` is the
  // duplicate-request guard (synchronous, so a double click or repeated
  // key press can't slip in before React re-renders).
  const stopSharing = useCallback(async () => {
    const active = syncer.getActive();
    if (active === null || syncer.isStopping()) return;
    syncer.setStopping(true);
    setStopState("stopping");
    try {
      const response = await fetch(`/api/live/countdown/${active.id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${active.ownerToken}` },
        cache: "no-store",
      });
      // 204 also covers "already gone" (e.g. expired) — the link is dead either way.
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (syncer.getActive() !== active) return;
      syncer.deactivate();
      setShare(null);
      setSyncFailing(false);
      setError(null);
      setStopState("idle");
      setStatus("stopped");
    } catch {
      syncer.setStopping(false);
      setStopState("failed");
    }
  }, [syncer]);

  return { status, share, error, syncFailing, startSharing, stopSharing, stopState };
}
