// Phase 9F — the Service Worker update-lifecycle decision logic,
// factored out the same way `ambient-player.ts` and `alarm-session.ts`
// factor theirs: a small, dependency-injected, framework-independent
// module `use-service-worker-update.ts` wires up against the real
// `navigator.serviceWorker`, directly unit-testable here with plain
// `EventTarget`-based fakes, no DOM/jsdom dependency.

import { SKIP_WAITING_MESSAGE_TYPE } from "./service-worker-policy";

/**
 * The structural subset of the real `ServiceWorker`/
 * `ServiceWorkerRegistration`/`ServiceWorkerContainer` DOM interfaces
 * this module depends on — every one of them is already a real
 * `EventTarget` in a browser, so a test fake only needs to extend
 * Node's built-in `EventTarget` and add the extra properties below.
 */
export type ServiceWorkerLike = {
  readonly state: string;
  postMessage(message: unknown): void;
  addEventListener(type: "statechange", listener: () => void): void;
  removeEventListener(type: "statechange", listener: () => void): void;
};

export type ServiceWorkerRegistrationLike = {
  readonly waiting: ServiceWorkerLike | null;
  readonly installing: ServiceWorkerLike | null;
  readonly active: ServiceWorkerLike | null;
  addEventListener(type: "updatefound", listener: () => void): void;
  removeEventListener(type: "updatefound", listener: () => void): void;
};

export type ServiceWorkerContainerLike = {
  readonly controller: ServiceWorkerLike | null;
  addEventListener(type: "controllerchange", listener: () => void): void;
  removeEventListener(type: "controllerchange", listener: () => void): void;
};

/**
 * `"none"` — no update pending, nothing to show.
 * `"update-waiting"` — a new Service Worker has installed and is waiting
 * for *this* tab's own explicit confirmation to activate (the approved
 * "Update available — Reload" case).
 * `"activated-elsewhere"` — a *different* open tab already confirmed the
 * update. `public/sw.js`'s existing `clients.claim()` (Phase 9C) means
 * every open tab's controller changes the moment that happens — including
 * this one, which never asked for it. This tab must not auto-reload on
 * that basis; it shows its own, differently-worded prompt instead, and
 * reloads only if *this* tab's own user clicks it.
 */
export type ServiceWorkerUpdateStatus = "none" | "update-waiting" | "activated-elsewhere";

export type ServiceWorkerUpdateController = {
  getSnapshot(): ServiceWorkerUpdateStatus;
  subscribe(listener: () => void): () => void;
  /**
   * The *only* path that can ever send `SKIP_WAITING_MESSAGE_TYPE` or
   * call `reload`. Every other function in this module only observes the
   * real Service Worker lifecycle; nothing here calls either on its own,
   * on a timer, or as a side effect of another tab's activity.
   */
  activate(): void;
  /**
   * Phase 9F — called by the caller (the React hook, on `visibilitychange`
   * — see `use-service-worker-update.ts`) once it has independently
   * confirmed, via a fresh `getRegistration()` lookup, that the
   * registration this controller was constructed with no longer exists.
   * Clears a stale "update-waiting" banner that `unregister()` can
   * otherwise leave behind forever while this page stays open: confirmed
   * by direct human browser testing, the already-held registration's
   * worker objects never fire a corresponding `statechange` in that
   * specific case, so nothing else in this module would ever notice on
   * its own. Scoped to `"update-waiting"` only, for the identical reason
   * every other reconciliation branch is — never clobbers a genuine
   * "activated-elsewhere" notification.
   */
  handleRegistrationMissing(): void;
  /**
   * Marks this controller instance as no longer in use, and removes
   * every listener it attached: `updatefound` on the registration,
   * `controllerchange` on the container, and the `statechange` listener
   * on whichever worker is currently being watched, if any. Any
   * in-flight async work (the registration-existence check inside
   * `activate()`) also checks the disposed flag before acting, so a
   * controller discarded mid-check (e.g. the hook swapping to a
   * different registration identity) can never mutate state nobody is
   * reading any more, and no listener outlives this instance.
   */
  dispose(): void;
};

/**
 * Deliberately never calls `registration.update()`, posts
 * `SKIP_WAITING_MESSAGE_TYPE`, or invokes `reload` except from inside
 * `activate()` — which only ever runs from an explicit user click (see
 * `UpdateBanner`). That is what makes the already-approved "never a
 * forced/automatic reload while a timer/Alarm/Ambient session may be
 * active" guarantee hold by construction, not convention — and,
 * critically, holds *per tab*: see `onControllerChange` for why a
 * different tab's own confirmed update must never auto-reload this one.
 */
export function createServiceWorkerUpdateController(
  registration: ServiceWorkerRegistrationLike,
  container: ServiceWorkerContainerLike,
  reload: () => void,
  // Phase 9F — a fresh, live lookup (the real `navigator.serviceWorker
  // .getRegistration()`), deliberately separate from the `registration`
  // object above: that object is captured once and can go stale (see
  // `handleRegistrationMissing`'s own doc comment), while this always
  // reflects what the browser currently, actually has. Used only to
  // re-verify right before `activate()` acts on a click — never polled,
  // never called on a timer.
  getRegistration: () => Promise<ServiceWorkerRegistrationLike | undefined>,
): ServiceWorkerUpdateController {
  // A waiting worker only represents a genuine update when an *active*
  // worker already exists for this registration — a brand-new
  // installation has nothing active yet, so `registration.active` is
  // reliably null right up until a first install's own worker is
  // promoted to it, which only happens *after* its "installed"
  // statechange has already fired (see watchInstallingWorker below).
  // Deliberately `registration.active`, not `container.controller`:
  // this specific page might not be controlled yet for reasons that
  // have nothing to do with whether an update is genuinely pending — a
  // hard reload deliberately leaves the page uncontrolled even when a
  // registration and an already-active worker genuinely exist (a
  // well-documented, intentional browser behavior) — so gating on the
  // controller here would incorrectly suppress a real pending update on
  // exactly that hard-reload case. Phase 9F — the first version of this
  // fix used `container.controller` for this and was wrong for that
  // reason; `registration.active` is scoped to the registration itself,
  // never to any one page's own controller status.
  let status: ServiceWorkerUpdateStatus = registration.waiting && registration.active ? "update-waiting" : "none";
  let initiatedBySelf = false;
  // Captures whether this page already had a controller *before* this
  // controller instance was ever constructed — the only reliable way to
  // distinguish the very first controllerchange a page ever sees (going
  // from no controller to one, via clients.claim() on a brand-new
  // installation — entirely normal, nothing "updated") from a genuine
  // cross-tab update replacing an already-active controller. Phase 9F —
  // without this, a first-ever install incorrectly showed the
  // "activated-elsewhere" banner, since both cases fire the identical
  // controllerchange event with initiatedBySelf still false.
  let hadController = Boolean(container.controller);
  // Phase 9F — dedupes a double-click on Reload from kicking off two
  // concurrent registration-existence checks (which could otherwise post
  // SKIP_WAITING twice, or race each other in confusing ways).
  let isActivating = false;
  // Phase 9F — set by dispose(); checked before any async callback
  // (the activate() existence check) acts, so a discarded controller
  // instance can never mutate state nobody is reading any more.
  let disposed = false;
  // Phase 9F — the worker (if any) watchInstallingWorker currently has a
  // live "statechange" listener attached to, and that exact listener
  // function, so dispose() can remove it. At most one worker is ever
  // being watched at a time: the previous one always either unsubscribes
  // itself (reaching "activated"/"redundant") or is superseded by a
  // newer updatefound before this is overwritten.
  let watchedWorker: ServiceWorkerLike | null = null;
  let watchedWorkerListener: (() => void) | null = null;
  const listeners = new Set<() => void>();

  function setStatus(next: ServiceWorkerUpdateStatus) {
    if (next === status) return;
    status = next;
    for (const listener of listeners) listener();
  }

  function watchInstallingWorker(worker: ServiceWorkerLike) {
    function onStateChange() {
      if (disposed) return;
      // See `status`'s own initial-value comment above for why this
      // checks `registration.active`, not `container.controller`: a
      // worker reaching "installed" with nothing yet active for this
      // registration is a brand-new install about to self-activate
      // immediately (registration.waiting is briefly, spuriously
      // truthy in that exact instant, per spec) — not a genuine update
      // waiting behind an existing version.
      if (worker.state === "installed" && registration.waiting && registration.active) {
        setStatus("update-waiting");
      } else if (worker.state === "activated") {
        // Phase 9F — this worker, which this controller was tracking as
        // a pending update, has now genuinely activated through some
        // path other than this tab's own activate() (e.g. DevTools'
        // manual "skipWaiting" control, or every older client simply
        // closing on its own — both completely normal, unforced parts
        // of the Service Worker lifecycle). registration.waiting is now
        // null, so a stale "update-waiting" banner whose own Reload
        // button would silently no-op is worse than showing nothing —
        // reconcile the displayed status with reality. Scoped to
        // `status === "update-waiting"` specifically so this can never
        // clobber a genuinely different, already-correct
        // "activated-elsewhere" notification set by onControllerChange
        // (for a real cross-tab update) — regardless of whether that
        // event fires before or after this one, since by the time this
        // runs, status would already have moved on from
        // "update-waiting" if that's what happened. Skipped when
        // `initiatedBySelf` is true: that path is already heading to a
        // real `reload()` via onControllerChange, so there is nothing
        // to reconcile.
        if (status === "update-waiting" && !initiatedBySelf) {
          setStatus("none");
        }
      } else if (worker.state === "redundant") {
        // This worker (which this controller was tracking as a pending
        // update) became redundant without ever activating — via one of
        // two genuinely different causes. Superseded by an even newer
        // worker: the newer one already occupies registration.waiting
        // by this point (updatefound for it fires, and its own
        // watchInstallingWorker call is attached, well before this one
        // is marked redundant), so there is still a real update to show
        // — status is deliberately left alone. Registration teardown
        // (registration.unregister(), or the user clearing site data
        // mid-session — igniwatch's own code never calls unregister()
        // itself): registration.waiting is then genuinely null with
        // nothing left to replace it, and status would otherwise stay
        // stuck at "update-waiting" pointing at a worker that no longer
        // exists — the same dead-banner risk the "activated" branch
        // above already guards against, just reached by a rarer cause.
        // Scoped to `status === "update-waiting"` for the identical
        // reason as that branch: this can never clobber an already-
        // correct "activated-elsewhere" notification.
        if (status === "update-waiting" && !registration.waiting) {
          setStatus("none");
        }
      }
      if (worker.state === "activated" || worker.state === "redundant") {
        worker.removeEventListener("statechange", onStateChange);
        if (watchedWorker === worker) {
          watchedWorker = null;
          watchedWorkerListener = null;
        }
      }
    }
    watchedWorker = worker;
    watchedWorkerListener = onStateChange;
    worker.addEventListener("statechange", onStateChange);
  }

  function onUpdateFound() {
    if (disposed) return;
    if (registration.installing) watchInstallingWorker(registration.installing);
  }

  function onControllerChange() {
    if (disposed) return;
    const isFirstInstall = !hadController;
    hadController = true;

    if (initiatedBySelf) {
      reload();
      return;
    }

    if (isFirstInstall) {
      // The very first claim of this page by a Service Worker — not a
      // different tab's confirmed update. Nothing was ever waiting from
      // this tab's own perspective, so there's nothing to show.
      return;
    }

    // A different tab's own user confirmed the update; this tab's
    // controller just changed as a side effect of clients.claim(), but
    // nobody here asked for it — never reload on its behalf.
    setStatus("activated-elsewhere");
  }

  registration.addEventListener("updatefound", onUpdateFound);
  container.addEventListener("controllerchange", onControllerChange);
  if (registration.installing) watchInstallingWorker(registration.installing);

  return {
    getSnapshot: () => status,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    activate() {
      if (status === "update-waiting") {
        // Phase 9F — re-verifies against a fresh, live lookup before
        // actually acting, rather than trusting the `registration`
        // object's own (possibly stale) `.waiting` property: confirmed
        // by direct human browser testing that `unregister()` while
        // this page stays open leaves that object's properties
        // unchanged, so the old synchronous-only check here would have
        // silently done nothing on a button that looked perfectly
        // clickable. Deduped against a double-click via `isActivating`.
        if (isActivating) return;
        isActivating = true;
        getRegistration()
          .then((liveRegistration) => {
            if (disposed) return;
            // Something else already resolved this while the check was
            // in flight (e.g. a controllerchange arrived) — never act
            // on a stale verdict, and never clobber whatever that
            // newer, more-authoritative transition decided.
            if (status !== "update-waiting") return;
            if (!liveRegistration || !liveRegistration.waiting) {
              // Confirmed gone — clear the stale notification rather
              // than leaving a button that silently does nothing.
              setStatus("none");
              return;
            }
            initiatedBySelf = true;
            liveRegistration.waiting.postMessage({ type: SKIP_WAITING_MESSAGE_TYPE });
          })
          .catch(() => {
            // Best-effort — a failed existence check must never throw;
            // the banner simply stays as it was, and a later click or
            // visibilitychange re-check gets another chance.
          })
          .finally(() => {
            isActivating = false;
          });
        return;
      }
      if (status === "activated-elsewhere") {
        // Nothing is waiting any more (it already activated elsewhere) —
        // this is a plain, explicit, user-clicked reload to pick up the
        // version that's already controlling this tab's future requests,
        // not a skipWaiting request. Reloading is always safe regardless
        // of registration state, so this needs no existence check.
        reload();
      }
    },
    handleRegistrationMissing() {
      if (disposed) return;
      if (status === "update-waiting") {
        setStatus("none");
      }
    },
    dispose() {
      disposed = true;
      registration.removeEventListener("updatefound", onUpdateFound);
      container.removeEventListener("controllerchange", onControllerChange);
      if (watchedWorker && watchedWorkerListener) {
        watchedWorker.removeEventListener("statechange", watchedWorkerListener);
        watchedWorker = null;
        watchedWorkerListener = null;
      }
    },
  };
}
