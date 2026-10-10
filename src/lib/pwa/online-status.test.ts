import { describe, expect, it, vi } from "vitest";
import { createOnlineStatusController } from "./online-status";

class FakeTarget extends EventTarget {}

describe("createOnlineStatusController — Phase 9F offline indicator", () => {
  it("starts from the given initial online state with no announcement", () => {
    const controller = createOnlineStatusController(new FakeTarget(), true);

    expect(controller.getSnapshot()).toEqual({ isOnline: true, announcement: "" });
  });

  it("starts offline when initialized offline, still with no announcement", () => {
    const controller = createOnlineStatusController(new FakeTarget(), false);

    expect(controller.getSnapshot()).toEqual({ isOnline: false, announcement: "" });
  });

  it("transitions to offline on an 'offline' event, producing an announcement, and notifies subscribers exactly once", () => {
    const target = new FakeTarget();
    const controller = createOnlineStatusController(target, true);
    const listener = vi.fn();
    controller.subscribe(listener);

    target.dispatchEvent(new Event("offline"));

    expect(controller.getSnapshot().isOnline).toBe(false);
    expect(controller.getSnapshot().announcement).not.toBe("");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("transitions back to online on an 'online' event, with a distinct announcement", () => {
    const target = new FakeTarget();
    const controller = createOnlineStatusController(target, false);
    const listener = vi.fn();
    controller.subscribe(listener);

    target.dispatchEvent(new Event("online"));

    expect(controller.getSnapshot().isOnline).toBe(true);
    expect(controller.getSnapshot().announcement).not.toBe("");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("does not notify for an event matching the current state (no redundant transitions)", () => {
    const target = new FakeTarget();
    const controller = createOnlineStatusController(target, true);
    const listener = vi.fn();
    controller.subscribe(listener);

    target.dispatchEvent(new Event("online"));

    expect(listener).not.toHaveBeenCalled();
  });

  it("returns the same snapshot reference across repeated reads with no transition in between (required by useSyncExternalStore)", () => {
    const controller = createOnlineStatusController(new FakeTarget(), true);

    expect(controller.getSnapshot()).toBe(controller.getSnapshot());
  });

  it("unsubscribe stops further notifications", () => {
    const target = new FakeTarget();
    const controller = createOnlineStatusController(target, true);
    const listener = vi.fn();
    const unsubscribe = controller.subscribe(listener);
    unsubscribe();

    target.dispatchEvent(new Event("offline"));

    expect(listener).not.toHaveBeenCalled();
  });
});
