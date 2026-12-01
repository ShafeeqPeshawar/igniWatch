import { describe, expect, it } from "vitest";
import {
  CLASSIC_PLAN,
  DEEP_WORK_PLAN,
  DEFAULT_RESOLVED_PLAN,
  configurePlan,
  createPomodoroState,
  plansEqual,
  resolveStoredPlan,
  resolveStoredPlanValue,
} from "./pomodoro";

const CUSTOM = { presetId: "custom", focusMs: 420_000, shortBreakMs: 180_000, longBreakMs: 660_000, focusSessionsTarget: 2 };

describe("resolveStoredPlanValue (the hydration-safe plan store's resolver)", () => {
  it("matches resolveStoredPlan for every stored shape", () => {
    for (const value of [
      { presetId: "classic" },
      { presetId: "deep-work" },
      CUSTOM,
      { presetId: "custom", focusMs: 1000 },
      { presetId: "bogus" },
    ]) {
      expect(resolveStoredPlanValue(value)).toEqual(resolveStoredPlan(JSON.stringify(value)));
    }
  });

  it("restores a saved Custom plan exactly (and clamps out-of-range values)", () => {
    expect(resolveStoredPlanValue(CUSTOM)).toEqual({
      presetId: "custom",
      plan: { focusMs: 420_000, shortBreakMs: 180_000, longBreakMs: 660_000, focusSessionsTarget: 2 },
    });
    expect(resolveStoredPlanValue({ ...CUSTOM, focusSessionsTarget: 99 }).plan.focusSessionsTarget).toBe(12);
  });

  it.each([null, undefined, "classic", 42, []])("falls back to Classic for %j", (value) => {
    expect(resolveStoredPlanValue(value)).toEqual(DEFAULT_RESOLVED_PLAN);
  });

  it("restores Deep Work", () => {
    expect(resolveStoredPlanValue({ presetId: "deep-work" })).toEqual({ presetId: "deep-work", plan: DEEP_WORK_PLAN });
  });
});

describe("plansEqual (settles the render-time plan sync in one update)", () => {
  it("compares by value, not identity", () => {
    expect(plansEqual(CLASSIC_PLAN, { ...CLASSIC_PLAN })).toBe(true);
    expect(plansEqual(CLASSIC_PLAN, DEEP_WORK_PLAN)).toBe(false);
    expect(plansEqual(CLASSIC_PLAN, { ...CLASSIC_PLAN, focusSessionsTarget: 5 })).toBe(false);
  });

  it("configurePlan with a resolved stored plan yields an equal plan, so the sync can't loop", () => {
    const stored = resolveStoredPlanValue(CUSTOM).plan;
    const configured = configurePlan(createPomodoroState(CLASSIC_PLAN), stored);
    expect(plansEqual(configured.plan, stored)).toBe(true);
  });
});
