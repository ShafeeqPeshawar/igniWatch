// Phase 9F — the offline/online indicator's decision logic, factored out
// the same dependency-injected way as every other PWA lib module here:
// `use-online-status.ts` wires this up against the real `window`, this
// file is directly unit-testable with a plain `EventTarget`-based fake.
//
// Deliberately does not claim `navigator.onLine` guarantees actual
// network reachability — it only reflects whether the OS/browser
// believes a network interface is connected, which can under-report a
// real outage (e.g. Wi-Fi connected with no working internet behind it)
// but essentially never over-reports one (if the browser says offline,
// it is). That asymmetry is an accepted, documented limitation here:
// every igniWatch tool already works fully offline once loaded
// (Stopwatch/Countdown/Pomodoro/World Clock/Time Zone Converter are all
// local-only — Phase 9A's own audit), so this stays a purely
// informational indicator; nothing in the app gates a real operation
// behind it.

export type OnlineStatusTarget = {
  addEventListener(type: "online" | "offline", listener: () => void): void;
  removeEventListener(type: "online" | "offline", listener: () => void): void;
};

/**
 * One snapshot object per state, replaced (a new reference) only on a
 * genuine transition — never recreated on every read. `use-online-status.ts`
 * feeds this straight into `useSyncExternalStore`, which requires
 * `getSnapshot()` to return a referentially-stable value between
 * notifications; `announcement` living inside the same snapshot is what
 * lets that hook avoid ever calling a state setter directly inside an
 * effect body.
 */
export type OnlineStatusSnapshot = {
  isOnline: boolean;
  announcement: string;
};

export type OnlineStatusController = {
  getSnapshot(): OnlineStatusSnapshot;
  subscribe(listener: () => void): () => void;
};

export function createOnlineStatusController(target: OnlineStatusTarget, initialOnLine: boolean): OnlineStatusController {
  // No announcement on the initial snapshot — only a genuine transition
  // (inside setOnline, below) ever produces one, matching this app's
  // existing "discrete transitions only, never on load" rule (see
  // docs/ACCESSIBILITY.md).
  let snapshot: OnlineStatusSnapshot = { isOnline: initialOnLine, announcement: "" };
  const listeners = new Set<() => void>();

  function setOnline(next: boolean) {
    if (next === snapshot.isOnline) return;
    snapshot = {
      isOnline: next,
      announcement: next ? "Back online" : "You're offline — some pages may be unavailable",
    };
    for (const listener of listeners) listener();
  }

  target.addEventListener("online", () => setOnline(true));
  target.addEventListener("offline", () => setOnline(false));

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
