import { afterEach, describe, expect, it, vi } from "vitest";

// `requestNotificationPermissionOnce` holds module-level in-flight-request
// state, so tests that exercise it need a genuinely fresh module instance —
// `vi.resetModules()` + a dynamic `import()` per test, the same pattern
// `use-alarm-audio-bridge.test.ts` already established for the calendar-
// alarm singleton. Tests that don't touch that state (capability detection,
// the pure toggle-intent decision) use a single static import for brevity.

function stubNotification(permission: NotificationPermission, requestImpl?: () => Promise<NotificationPermission>) {
  const requestPermission = vi.fn(requestImpl ?? (() => Promise.resolve(permission)));
  class FakeNotification {
    static permission = permission;
    static requestPermission = requestPermission;
  }
  vi.stubGlobal("window", { Notification: FakeNotification });
  return { FakeNotification, requestPermission };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("resolveNotificationCapability", () => {
  it("reads 'unsupported' when window has no Notification (and on SSR, where window is undefined)", async () => {
    const { resolveNotificationCapability } = await import("./notification-capability");
    expect(resolveNotificationCapability()).toBe("unsupported");
  });

  it("reads 'unsupported' when window exists but Notification does not", async () => {
    vi.stubGlobal("window", {});
    const { resolveNotificationCapability } = await import("./notification-capability");
    expect(resolveNotificationCapability()).toBe("unsupported");
  });

  it("reads 'default' when supported and permission is default", async () => {
    stubNotification("default");
    const { resolveNotificationCapability } = await import("./notification-capability");
    expect(resolveNotificationCapability()).toBe("default");
  });

  it("reads 'granted' when supported and permission is granted", async () => {
    stubNotification("granted");
    const { resolveNotificationCapability } = await import("./notification-capability");
    expect(resolveNotificationCapability()).toBe("granted");
  });

  it("reads 'denied' when supported and permission is denied", async () => {
    stubNotification("denied");
    const { resolveNotificationCapability } = await import("./notification-capability");
    expect(resolveNotificationCapability()).toBe("denied");
  });
});

describe("requestNotificationPermission", () => {
  it("resolves 'granted' when the browser grants", async () => {
    stubNotification("default", () => Promise.resolve("granted"));
    const { requestNotificationPermission } = await import("./notification-capability");
    expect(await requestNotificationPermission()).toBe("granted");
  });

  it("resolves 'denied' when the browser denies", async () => {
    stubNotification("default", () => Promise.resolve("denied"));
    const { requestNotificationPermission } = await import("./notification-capability");
    expect(await requestNotificationPermission()).toBe("denied");
  });

  it("resolves 'default' when the browser leaves it default (e.g. the prompt was dismissed)", async () => {
    stubNotification("default", () => Promise.resolve("default"));
    const { requestNotificationPermission } = await import("./notification-capability");
    expect(await requestNotificationPermission()).toBe("default");
  });

  it("never throws on rejection — falls back to the current actual capability", async () => {
    const { requestPermission } = stubNotification("default", () => Promise.reject(new Error("blocked")));
    const { requestNotificationPermission } = await import("./notification-capability");
    await expect(requestNotificationPermission()).resolves.not.toThrow;
    const result = await requestNotificationPermission();
    expect(result).toBe("default"); // falls back to resolveNotificationCapability()'s reading
    expect(requestPermission).toHaveBeenCalled();
  });

  it("resolves 'unsupported' without calling anything when unsupported", async () => {
    const { requestNotificationPermission } = await import("./notification-capability");
    expect(await requestNotificationPermission()).toBe("unsupported");
  });
});

describe("requestNotificationPermissionOnce — duplicate-request dedup", () => {
  it("a single call triggers exactly one underlying requestPermission() call", async () => {
    const { requestPermission } = stubNotification("default", () => Promise.resolve("granted"));
    const { requestNotificationPermissionOnce } = await import("./notification-capability");

    await requestNotificationPermissionOnce();

    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it("concurrent calls while one is already in flight share the same promise and trigger only one underlying call", async () => {
    let resolveUnderlying: (value: NotificationPermission) => void = () => {};
    const underlying = new Promise<NotificationPermission>((resolve) => {
      resolveUnderlying = resolve;
    });
    const { requestPermission } = stubNotification("default", () => underlying);
    const { requestNotificationPermissionOnce } = await import("./notification-capability");

    const first = requestNotificationPermissionOnce();
    const second = requestNotificationPermissionOnce();
    const third = requestNotificationPermissionOnce();

    expect(requestPermission).toHaveBeenCalledTimes(1);

    resolveUnderlying("granted");
    const [a, b, c] = await Promise.all([first, second, third]);
    expect(a).toBe("granted");
    expect(b).toBe("granted");
    expect(c).toBe("granted");
    expect(requestPermission).toHaveBeenCalledTimes(1);
  });

  it("a later call after the in-flight request settles triggers a fresh underlying call", async () => {
    const { requestPermission } = stubNotification("default", () => Promise.resolve("granted"));
    const { requestNotificationPermissionOnce } = await import("./notification-capability");

    await requestNotificationPermissionOnce();
    await requestNotificationPermissionOnce();

    expect(requestPermission).toHaveBeenCalledTimes(2);
  });
});

// Phase 7D.2 correction (pre-human-review audit) — this describe block
// already fully covers the pure decision behavior the audit's UI fix
// depended on: denied+true->explicit-OFF->false and
// denied+false->attempted-ON->no-request are both proven by the two tests
// below (no new pure-function coverage was needed for the fix itself).
// The remaining audit test items — the "Turn off for this alarm"
// unsupported action, and "unrelated field edits preserve notify" — are
// deliberately NOT extracted into a pure helper: the former is an
// unconditional `setNotify(false)` with no branching to test in isolation,
// and the latter is a structural property of AlarmFormDialog's own state
// management (no code path touches `notify` except an explicit click) —
// both are verified by direct code review and confirmed in human browser
// testing, not a component-testing dependency this codebase deliberately
// doesn't have.
describe("resolveNotifyToggleIntent", () => {
  it("next=false -> 'set-false' for every capability state", async () => {
    const { resolveNotifyToggleIntent } = await import("./notification-capability");
    expect(resolveNotifyToggleIntent(false, "unsupported")).toBe("set-false");
    expect(resolveNotifyToggleIntent(false, "default")).toBe("set-false");
    expect(resolveNotifyToggleIntent(false, "granted")).toBe("set-false");
    expect(resolveNotifyToggleIntent(false, "denied")).toBe("set-false");
  });

  it("next=true + granted -> 'set-true' (no request)", async () => {
    const { resolveNotifyToggleIntent } = await import("./notification-capability");
    expect(resolveNotifyToggleIntent(true, "granted")).toBe("set-true");
  });

  it("next=true + default -> 'request-permission'", async () => {
    const { resolveNotifyToggleIntent } = await import("./notification-capability");
    expect(resolveNotifyToggleIntent(true, "default")).toBe("request-permission");
  });

  it("next=true + denied -> 'no-op' (never requests again)", async () => {
    const { resolveNotifyToggleIntent } = await import("./notification-capability");
    expect(resolveNotifyToggleIntent(true, "denied")).toBe("no-op");
  });

  it("next=true + unsupported -> 'no-op' (cannot request)", async () => {
    const { resolveNotifyToggleIntent } = await import("./notification-capability");
    expect(resolveNotifyToggleIntent(true, "unsupported")).toBe("no-op");
  });

  it("the intent is never 'set-true' unless capability is already granted — the structural guarantee that notify can only become true via already-granted or a caller-confirmed granted request result", async () => {
    const { resolveNotifyToggleIntent } = await import("./notification-capability");
    const states: Array<"unsupported" | "default" | "granted" | "denied"> = ["unsupported", "default", "granted", "denied"];
    for (const state of states) {
      const intent = resolveNotifyToggleIntent(true, state);
      if (intent === "set-true") {
        expect(state).toBe("granted");
      }
    }
  });
});
