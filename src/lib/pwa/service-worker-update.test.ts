import { describe, expect, it, vi } from "vitest";
import { SKIP_WAITING_MESSAGE_TYPE } from "./service-worker-policy";
import {
  createServiceWorkerUpdateController,
  type ServiceWorkerContainerLike,
  type ServiceWorkerLike,
  type ServiceWorkerRegistrationLike,
} from "./service-worker-update";

/**
 * Every real `ServiceWorker`/`ServiceWorkerRegistration`/
 * `ServiceWorkerContainer` is already an `EventTarget` — these fakes just
 * extend Node's built-in one and add the extra properties the controller
 * reads, mirroring the Fetch-API-fake style `service-worker-policy.test.ts`
 * already uses for `Request`/`Response`/`Cache`.
 */
class FakeServiceWorker extends EventTarget implements ServiceWorkerLike {
  state: string;
  postMessage = vi.fn();

  constructor(state: string) {
    super();
    this.state = state;
  }

  setState(state: string) {
    this.state = state;
    this.dispatchEvent(new Event("statechange"));
  }
}

class FakeRegistration extends EventTarget implements ServiceWorkerRegistrationLike {
  waiting: FakeServiceWorker | null = null;
  installing: FakeServiceWorker | null = null;
  active: FakeServiceWorker | null = null;

  triggerUpdateFound() {
    this.dispatchEvent(new Event("updatefound"));
  }
}

class FakeContainer extends EventTarget implements ServiceWorkerContainerLike {
  controller: FakeServiceWorker | null = null;

  triggerControllerChange() {
    this.dispatchEvent(new Event("controllerchange"));
  }
}

/**
 * The default fake for the controller's 4th dependency (the fresh, live
 * `getRegistration()` lookup `activate()` now re-verifies against) —
 * mirrors whatever the test's own `registration` currently reports,
 * unless a test deliberately wants to simulate it going missing or
 * diverging (resolving to something else, or `undefined`).
 */
function fakeGetRegistration(registration: ServiceWorkerRegistrationLike | undefined) {
  return () => Promise.resolve(registration);
}

/**
 * Flushes pending microtasks — `activate()`'s existence check is a
 * `.then().catch().finally()` chain, so assertions made right after
 * calling `activate()` need this before they can see its result.
 */
async function flushAsync() {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe("createServiceWorkerUpdateController — Phase 9F update lifecycle", () => {
  it("starts at 'none' when nothing is waiting or installing", () => {
    const registration = new FakeRegistration();
    const controller = createServiceWorkerUpdateController(
      registration,
      new FakeContainer(),
      vi.fn(),
      fakeGetRegistration(registration),
    );

    expect(controller.getSnapshot()).toBe("none");
  });

  it("starts at 'update-waiting' when a worker is already waiting at construction time, given a genuinely active worker exists", () => {
    const registration = new FakeRegistration();
    registration.active = new FakeServiceWorker("activated"); // a genuine update: something is already active, and a newer version is waiting behind it
    registration.waiting = new FakeServiceWorker("installed");

    const controller = createServiceWorkerUpdateController(
      registration,
      new FakeContainer(),
      vi.fn(),
      fakeGetRegistration(registration),
    );

    expect(controller.getSnapshot()).toBe("update-waiting");
  });

  it("detects a newly installed waiting worker via updatefound + statechange, and notifies subscribers", () => {
    const registration = new FakeRegistration();
    registration.active = new FakeServiceWorker("activated"); // the existing, still-active version this update is waiting behind
    const controller = createServiceWorkerUpdateController(
      registration,
      new FakeContainer(),
      vi.fn(),
      fakeGetRegistration(registration),
    );
    const listener = vi.fn();
    controller.subscribe(listener);

    const installingWorker = new FakeServiceWorker("installing");
    registration.installing = installingWorker;
    registration.triggerUpdateFound();
    registration.waiting = installingWorker; // mirrors the real lifecycle: installing -> waiting once installed
    installingWorker.setState("installed");

    expect(controller.getSnapshot()).toBe("update-waiting");
    expect(listener).toHaveBeenCalled();
  });

  it("never calls postMessage or reload on its own — construction and detection alone trigger nothing", () => {
    const registration = new FakeRegistration();
    registration.active = new FakeServiceWorker("activated");
    const waitingWorker = new FakeServiceWorker("installed");
    registration.waiting = waitingWorker;
    const reload = vi.fn();

    createServiceWorkerUpdateController(registration, new FakeContainer(), reload, fakeGetRegistration(registration));

    expect(waitingWorker.postMessage).not.toHaveBeenCalled();
    expect(reload).not.toHaveBeenCalled();
  });

  it("activate() posts a validated SKIP_WAITING message only when explicitly called", async () => {
    const registration = new FakeRegistration();
    registration.active = new FakeServiceWorker("activated");
    const waitingWorker = new FakeServiceWorker("installed");
    registration.waiting = waitingWorker;
    const controller = createServiceWorkerUpdateController(
      registration,
      new FakeContainer(),
      vi.fn(),
      fakeGetRegistration(registration),
    );

    expect(waitingWorker.postMessage).not.toHaveBeenCalled();
    controller.activate();
    await flushAsync();

    expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: SKIP_WAITING_MESSAGE_TYPE });
  });

  it("reloads this tab on controllerchange only after this tab's own activate() call has completed its existence check", async () => {
    const registration = new FakeRegistration();
    registration.active = new FakeServiceWorker("activated");
    registration.waiting = new FakeServiceWorker("installed");
    const container = new FakeContainer();
    const reload = vi.fn();
    const controller = createServiceWorkerUpdateController(registration, container, reload, fakeGetRegistration(registration));

    controller.activate();
    await flushAsync();
    container.triggerControllerChange();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("does NOT reload when controllerchange fires without this tab having called activate() (a different tab's update)", () => {
    const registration = new FakeRegistration();
    const container = new FakeContainer();
    container.controller = new FakeServiceWorker("activated"); // a controller already existed — this is a genuine update, not a first install
    const reload = vi.fn();
    createServiceWorkerUpdateController(registration, container, reload, fakeGetRegistration(registration));

    container.triggerControllerChange();

    expect(reload).not.toHaveBeenCalled();
  });

  it("moves to 'activated-elsewhere' when controllerchange fires without this tab's own activate() call, given an existing controller is being replaced", () => {
    const registration = new FakeRegistration();
    const container = new FakeContainer();
    container.controller = new FakeServiceWorker("activated"); // a controller already existed — this is a genuine update, not a first install
    const controller = createServiceWorkerUpdateController(
      registration,
      container,
      vi.fn(),
      fakeGetRegistration(registration),
    );
    const listener = vi.fn();
    controller.subscribe(listener);

    container.triggerControllerChange();

    expect(controller.getSnapshot()).toBe("activated-elsewhere");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("activate() performs a plain, explicit reload (no SKIP_WAITING message) once status is 'activated-elsewhere'", () => {
    const registration = new FakeRegistration();
    const container = new FakeContainer();
    container.controller = new FakeServiceWorker("activated"); // a controller already existed — this is a genuine update, not a first install
    const reload = vi.fn();
    const controller = createServiceWorkerUpdateController(registration, container, reload, fakeGetRegistration(registration));

    container.triggerControllerChange(); // a different tab already activated
    controller.activate();

    expect(reload).toHaveBeenCalledTimes(1);
  });

  describe("first-ever installation vs. a genuine update (Phase 9F)", () => {
    it("does NOT show 'activated-elsewhere' for the very first controllerchange a page ever sees (no prior controller — a brand-new install)", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = null; // no controller existed before this instance was even constructed
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      container.triggerControllerChange(); // clients.claim() on this page's very first install

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).not.toHaveBeenCalled();
    });

    it("DOES show 'activated-elsewhere' when an existing controller is genuinely replaced", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated"); // a controller already existed
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      container.triggerControllerChange(); // a different tab's update replaces the existing controller

      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });

    it("distinguishes the two over time: a first-install controllerchange is suppressed, but a later, genuine update from another tab still shows the banner", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = null; // brand-new install, nothing controlling this page yet
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      // This page's own very first installation claims it.
      container.controller = new FakeServiceWorker("activated");
      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("none");

      // Later, a genuinely different update (from another tab) replaces
      // that controller — this time it must be shown.
      container.controller = new FakeServiceWorker("activated");
      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });
  });

  describe("first-install transient waiting state vs. a genuine waiting update (Phase 9F)", () => {
    it("does NOT show 'update-waiting' for a brand-new install's worker that only momentarily touches registration.waiting before self-activating", () => {
      const registration = new FakeRegistration();
      registration.active = null; // nothing has ever been active for this registration — a true first install
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();

      // Mirrors real browser behavior: every installing worker is
      // assigned to registration.waiting the instant it reaches
      // "installed", even when (as here) nothing is active yet for it
      // to actually wait behind — it gets promoted to active again
      // almost immediately.
      registration.waiting = installingWorker;
      installingWorker.setState("installed");

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).not.toHaveBeenCalled();

      // The browser promotes it to active and claims this (previously
      // uncontrolled) page — including this worker's own "activated"
      // statechange, which the fix now keeps listening for.
      registration.waiting = null;
      registration.active = installingWorker;
      installingWorker.setState("activated");
      container.controller = installingWorker;
      container.triggerControllerChange();

      expect(controller.getSnapshot()).toBe("none"); // still correctly nothing to show
      expect(listener).not.toHaveBeenCalled(); // never transitioned at any point, so never notified
    });

    it("DOES show 'update-waiting' for a genuine update, where an active worker already exists behind the waiting one", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated"); // the existing, still-active version
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");

      expect(controller.getSnapshot()).toBe("update-waiting");
    });

    it("still shows 'update-waiting' for an existing registration even when this particular page has no controller yet (e.g. a hard reload)", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated"); // the registration genuinely already has an active worker
      registration.waiting = new FakeServiceWorker("installed"); // ...and a genuine update already waiting behind it
      const container = new FakeContainer();
      container.controller = null; // this page isn't controlled yet — e.g. a hard reload deliberately leaves it uncontrolled

      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      expect(controller.getSnapshot()).toBe("update-waiting");
    });
  });

  describe("reconciling a stale 'update-waiting' status with reality (Phase 9F)", () => {
    it("clears a stale 'update-waiting' status once the watched worker activates through a path other than this tab's own activate() click", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // Activates through some means other than this tab's own Reload
      // click — e.g. DevTools' manual "skipWaiting" control, or every
      // older client simply closing on its own. registration.waiting
      // genuinely becomes null, matching the human-confirmed DevTools
      // evidence that produced this fix.
      registration.waiting = null;
      registration.active = installingWorker;
      installingWorker.setState("activated");

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).toHaveBeenCalledTimes(2); // once into update-waiting, once reconciled back to none
    });

    it("clears a stale 'update-waiting' status when a watched worker becomes redundant with no replacement (registration teardown)", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // The registration itself is torn down — registration.unregister()
      // (igniwatch's own code never calls this itself; DevTools'
      // "Unregister," or the user clearing site data mid-session, both
      // can) — nothing replaces the waiting worker, so
      // registration.waiting genuinely becomes null, with nothing left
      // behind it.
      registration.waiting = null;
      installingWorker.setState("redundant");

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).toHaveBeenCalledTimes(2); // once into update-waiting, once reconciled back to none
    });

    it("preserves the update notification when a redundant worker is immediately replaced by another worker that's already waiting", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const firstWorker = new FakeServiceWorker("installing");
      registration.installing = firstWorker;
      registration.triggerUpdateFound();
      registration.waiting = firstWorker;
      firstWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // A newer worker has already taken over the waiting slot by the
      // time the first one is marked redundant — there's still a real
      // update to show, just for a different worker now.
      const secondWorker = new FakeServiceWorker("installed");
      registration.waiting = secondWorker;
      firstWorker.setState("redundant");

      expect(controller.getSnapshot()).toBe("update-waiting");
    });

    it("keeps a replacement worker's own lifecycle tracking intact while it's still installing, and still shows the notification correctly once it completes", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const firstWorker = new FakeServiceWorker("installing");
      registration.installing = firstWorker;
      registration.triggerUpdateFound();
      registration.waiting = firstWorker;
      firstWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // A second, even newer deploy starts installing while the first
      // is still genuinely sitting in registration.waiting — its own
      // updatefound/watchInstallingWorker tracking is attached,
      // independent of the first worker's own.
      const secondWorker = new FakeServiceWorker("installing");
      registration.installing = secondWorker;
      registration.triggerUpdateFound();
      expect(controller.getSnapshot()).toBe("update-waiting"); // unaffected while the replacement is still only installing

      // The second worker finishes installing — this is also the point
      // the first one is superseded: registration.waiting swaps to the
      // second worker, and the first becomes redundant.
      registration.waiting = secondWorker;
      firstWorker.setState("redundant");
      expect(controller.getSnapshot()).toBe("update-waiting"); // correctly preserved — the second worker is now genuinely waiting

      secondWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting"); // the second worker's own tracking still correctly (re)confirms it
    });

    it("never overwrites an existing 'activated-elsewhere' notification when a separately-tracked replacement worker later becomes redundant", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated"); // a controller already existed
      registration.active = container.controller;
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const firstWorker = new FakeServiceWorker("installing");
      registration.installing = firstWorker;
      registration.triggerUpdateFound();
      registration.waiting = firstWorker;
      firstWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // A different tab's user confirms this update — this tab's
      // notification correctly becomes "activated-elsewhere".
      registration.waiting = null;
      registration.active = firstWorker;
      container.controller = firstWorker;
      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("activated-elsewhere");

      // Later, a second, separately-tracked worker (from an update
      // check that started before the above resolved) becomes
      // redundant with nothing waiting behind it. Must not clobber the
      // already-correct notification.
      const secondWorker = new FakeServiceWorker("installing");
      registration.installing = secondWorker;
      registration.triggerUpdateFound();
      registration.waiting = null;
      secondWorker.setState("redundant");

      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });

    it("preserves a genuine cross-tab 'activated-elsewhere' notification when controllerchange fires BEFORE the worker's own 'activated' statechange", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated"); // a controller already existed
      registration.active = container.controller;
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // Another tab's user confirms the update; this tab observes the
      // controllerchange first...
      registration.waiting = null;
      registration.active = installingWorker;
      container.controller = installingWorker;
      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("activated-elsewhere");

      // ...and only afterward does this same worker's own "activated"
      // statechange arrive. It must not clobber the already-correct
      // notification.
      installingWorker.setState("activated");
      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });

    it("preserves a genuine cross-tab 'activated-elsewhere' notification when the worker's own 'activated' statechange fires BEFORE controllerchange", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated");
      registration.active = container.controller;
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // The worker's own "activated" statechange arrives first this time.
      registration.waiting = null;
      registration.active = installingWorker;
      installingWorker.setState("activated");
      expect(controller.getSnapshot()).toBe("none"); // correctly reconciled — nothing else has said otherwise yet

      // The container's controllerchange arrives moments later,
      // correctly establishing the real cross-tab notification.
      container.controller = installingWorker;
      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });

    it("does not interfere with a self-initiated reload when the worker's own 'activated' statechange also fires", async () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const waitingWorker = new FakeServiceWorker("installed");
      registration.waiting = waitingWorker;
      const container = new FakeContainer();
      const reload = vi.fn();
      const controller = createServiceWorkerUpdateController(registration, container, reload, fakeGetRegistration(registration));

      controller.activate(); // kicks off the existence check
      await flushAsync(); // initiatedBySelf = true, SKIP_WAITING posted
      registration.waiting = null;
      registration.active = waitingWorker;
      waitingWorker.setState("activated"); // the worker's own statechange also fires
      container.triggerControllerChange();

      expect(reload).toHaveBeenCalledTimes(1); // the real reload still happens, exactly once
    });
  });

  describe("handleRegistrationMissing — Phase 9F registration-removal correction", () => {
    it("clears a stale 'update-waiting' status when the caller confirms the registration no longer exists", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");
      expect(controller.getSnapshot()).toBe("update-waiting");

      // DevTools "Unregister" (or the user clearing site data) while
      // this page stays open — confirmed by direct human testing that
      // the held registration's worker never fires a corresponding
      // statechange. The caller (the React hook, on visibilitychange)
      // is responsible for detecting this and reporting it here.
      controller.handleRegistrationMissing();

      expect(controller.getSnapshot()).toBe("none");
    });

    it("is a no-op when nothing is pending", () => {
      const registration = new FakeRegistration();
      const controller = createServiceWorkerUpdateController(
        registration,
        new FakeContainer(),
        vi.fn(),
        fakeGetRegistration(registration),
      );

      controller.handleRegistrationMissing();

      expect(controller.getSnapshot()).toBe("none");
    });

    it("never overwrites a genuine 'activated-elsewhere' notification", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated");
      registration.active = container.controller;
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("activated-elsewhere");

      controller.handleRegistrationMissing();

      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });

    it("does nothing once disposed", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      registration.waiting = new FakeServiceWorker("installed");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      expect(controller.getSnapshot()).toBe("update-waiting");

      controller.dispose();
      controller.handleRegistrationMissing();

      expect(controller.getSnapshot()).toBe("update-waiting"); // unchanged — a disposed controller never mutates
    });
  });

  describe("dispose() removes every listener it attached (Phase 9F)", () => {
    it("removes the updatefound listener — a later updatefound has no effect", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      controller.dispose();

      // Fires the real event dispose() is supposed to have unsubscribed
      // from — if the listener were still attached, this would attach a
      // fresh watchInstallingWorker and eventually set "update-waiting".
      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();
      registration.waiting = installingWorker;
      installingWorker.setState("installed");

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).not.toHaveBeenCalled();
    });

    it("removes the controllerchange listener — a later controllerchange has no effect", () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated"); // a controller already existed
      registration.active = container.controller;
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      controller.dispose();
      container.triggerControllerChange(); // would normally produce "activated-elsewhere"

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).not.toHaveBeenCalled();
    });

    it("removes an in-flight worker's statechange listener — a later statechange on that worker has no effect", () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );
      const listener = vi.fn();
      controller.subscribe(listener);

      // A worker is still mid-lifecycle (only "installing") when
      // dispose() is called — its statechange listener must be removed
      // even though it never reached "activated"/"redundant" to
      // unsubscribe itself.
      const installingWorker = new FakeServiceWorker("installing");
      registration.installing = installingWorker;
      registration.triggerUpdateFound();

      controller.dispose();

      registration.waiting = installingWorker;
      installingWorker.setState("installed"); // would normally produce "update-waiting"

      expect(controller.getSnapshot()).toBe("none");
      expect(listener).not.toHaveBeenCalled();
    });

    it("preserves first-install behaviour, multi-tab safety, and async activation for a controller that was never disposed", async () => {
      // A plain regression check that none of the dispose()/listener-
      // tracking changes above altered ordinary behaviour for a
      // controller that lives its whole life undisposed.
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const waitingWorker = new FakeServiceWorker("installed");
      registration.waiting = waitingWorker;
      const container = new FakeContainer();
      const reload = vi.fn();
      const controller = createServiceWorkerUpdateController(registration, container, reload, fakeGetRegistration(registration));

      expect(controller.getSnapshot()).toBe("update-waiting");
      controller.activate();
      await flushAsync();
      expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: SKIP_WAITING_MESSAGE_TYPE });

      container.triggerControllerChange();
      expect(reload).toHaveBeenCalledTimes(1);
    });
  });

  describe("activate() re-verifies the registration before acting (Phase 9F)", () => {
    it("posts SKIP_WAITING using a fresh, live registration lookup", async () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const waitingWorker = new FakeServiceWorker("installed");
      registration.waiting = waitingWorker;
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      controller.activate();
      await flushAsync();

      expect(waitingWorker.postMessage).toHaveBeenCalledWith({ type: SKIP_WAITING_MESSAGE_TYPE });
    });

    it("clears the stale notification instead of posting a message when the live lookup confirms the registration is gone", async () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const waitingWorker = new FakeServiceWorker("installed");
      registration.waiting = waitingWorker;
      const container = new FakeContainer();
      // The live, fresh lookup — what a real getRegistration() call
      // would now return after DevTools "Unregister" — confirms nothing
      // exists any more, even though the controller's own `registration`
      // object (captured at construction) still reports `waiting` as
      // truthy.
      const controller = createServiceWorkerUpdateController(registration, container, vi.fn(), () =>
        Promise.resolve(undefined),
      );

      controller.activate();
      await flushAsync();

      expect(waitingWorker.postMessage).not.toHaveBeenCalled();
      expect(controller.getSnapshot()).toBe("none");
    });

    it("clears the stale notification when the live registration exists but no longer has a waiting worker", async () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      registration.waiting = new FakeServiceWorker("installed");
      const container = new FakeContainer();
      const liveRegistrationWithNoWaiting = new FakeRegistration();
      liveRegistrationWithNoWaiting.active = new FakeServiceWorker("activated");
      const controller = createServiceWorkerUpdateController(registration, container, vi.fn(), () =>
        Promise.resolve(liveRegistrationWithNoWaiting),
      );

      controller.activate();
      await flushAsync();

      expect(controller.getSnapshot()).toBe("none");
    });
  });

  describe("activate()'s async existence check handles races safely (Phase 9F)", () => {
    it("does not send a second SKIP_WAITING message for a rapid double-click", async () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const waitingWorker = new FakeServiceWorker("installed");
      registration.waiting = waitingWorker;
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      controller.activate();
      controller.activate(); // rapid double-click, before the first check resolves
      await flushAsync();

      expect(waitingWorker.postMessage).toHaveBeenCalledTimes(1);
    });

    it("does nothing once the controller has been disposed, even if a check was already in flight", async () => {
      const registration = new FakeRegistration();
      registration.active = new FakeServiceWorker("activated");
      const waitingWorker = new FakeServiceWorker("installed");
      registration.waiting = waitingWorker;
      const container = new FakeContainer();
      const controller = createServiceWorkerUpdateController(
        registration,
        container,
        vi.fn(),
        fakeGetRegistration(registration),
      );

      controller.activate();
      controller.dispose();
      await flushAsync();

      expect(waitingWorker.postMessage).not.toHaveBeenCalled();
    });

    it("does not let a stale, in-flight existence check clobber a newer, already-resolved status change", async () => {
      const registration = new FakeRegistration();
      const container = new FakeContainer();
      container.controller = new FakeServiceWorker("activated");
      registration.active = container.controller;
      registration.waiting = new FakeServiceWorker("installed");

      // A slow getRegistration() lookup that doesn't resolve until the
      // test explicitly releases it.
      let resolveLookup!: (value: ServiceWorkerRegistrationLike | undefined) => void;
      const slowGetRegistration = () =>
        new Promise<ServiceWorkerRegistrationLike | undefined>((resolve) => {
          resolveLookup = resolve;
        });
      const controller = createServiceWorkerUpdateController(registration, container, vi.fn(), slowGetRegistration);
      expect(controller.getSnapshot()).toBe("update-waiting");

      controller.activate(); // kicks off the slow lookup, still pending

      // While that check is still in flight, a genuine cross-tab update
      // resolves this tab's status to something else entirely.
      registration.waiting = null;
      container.triggerControllerChange();
      expect(controller.getSnapshot()).toBe("activated-elsewhere");

      // The slow lookup now finally resolves, confirming the (now
      // stale) original registration still looked fine at the time it
      // was asked — it must not act on that stale verdict and
      // overwrite the already-correct, newer notification.
      resolveLookup(registration);
      await flushAsync();

      expect(controller.getSnapshot()).toBe("activated-elsewhere");
    });
  });

  it("unsubscribe stops further notifications", () => {
    const registration = new FakeRegistration();
    const container = new FakeContainer();
    const controller = createServiceWorkerUpdateController(
      registration,
      container,
      vi.fn(),
      fakeGetRegistration(registration),
    );
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    unsubscribe();

    container.triggerControllerChange();

    expect(listener).not.toHaveBeenCalled();
  });
});
