import { describe, expect, it } from "vitest";
import { resolveWallTime } from "@/lib/timezone/wall-time";
import { createScheduledItem, getMostRecentOccurrenceAtOrBefore, getNextOccurrence, occurrenceKey, updateScheduledItem } from "./occurrence";
import type { ScheduledItemDefinition } from "./scheduled-item";

// Confirmed by wall-time.test.ts's own fixtures (getDayRelationship assertions
// formatting `resolved.instant` as "Sunday, September 20, 2026"): 2026-09-20
// is a Sunday, so 2026-09-21 is the following Monday — reused here rather than
// independently re-deriving a weekday-of-date fact this project's own test
// suite already established.
const SUNDAY = { year: 2026, month: 9, day: 20 };
const MONDAY = { year: 2026, month: 9, day: 21 };
const TIME_ZONE = "Europe/London";

// Fixed, deliberately far-past createdAt for every fixture in this file
// except the dedicated "creation boundary" / "createScheduledItem" blocks
// below — keeps every pre-existing occurrence-search test unaffected by
// the Phase 7B.1 creation-existence floor.
const LONG_AGO = Date.UTC(2000, 0, 1);

function makeDefinition(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
  return {
    id: "def-1",
    kind: "alarm",
    label: "",
    recurrence: { type: "daily", hour: 7, minute: 30 },
    enabled: true,
    notify: false,
    createdAt: LONG_AGO,
    scheduleEffectiveFrom: null,
    lastHandledOccurrenceKey: null,
    ...overrides,
  };
}

describe("occurrenceKey", () => {
  it("is deterministic for the same definition id and instant", () => {
    expect(occurrenceKey("def-1", 1000)).toBe(occurrenceKey("def-1", 1000));
  });

  it("distinguishes two different definitions at the exact same instant", () => {
    expect(occurrenceKey("def-1", 1000)).not.toBe(occurrenceKey("def-2", 1000));
  });

  it("distinguishes the same definition at two different instants", () => {
    expect(occurrenceKey("def-1", 1000)).not.toBe(occurrenceKey("def-1", 2000));
  });
});

describe("getNextOccurrence — once", () => {
  it("returns the stored occurrence when it is still in the future", () => {
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 9, day: 24 }, hour: 14, minute: 0 },
    });
    const expected = resolveWallTime({ year: 2026, month: 9, day: 24, hour: 14, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const afterInstant = Date.UTC(2026, 8, 20, 0, 0, 0);

    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    expect(result.status).toBe("occurrence");
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
      expect(result.key).toBe(occurrenceKey(definition.id, expected.instant));
    }
  });

  it("does not manufacture a future occurrence once the stored time is already past", () => {
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 9, day: 20 }, hour: 14, minute: 0 },
    });
    const afterInstant = Date.UTC(2026, 8, 25, 0, 0, 0); // well after Sep 20
    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });
});

describe("getNextOccurrence — daily", () => {
  it("finds today's occurrence when it is still ahead", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 20, minute: 0 } });
    const afterInstant = Date.UTC(2026, 5, 15, 9, 0, 0); // 09:00 UTC, well before 20:00 local
    const expected = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 20, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("rolls to tomorrow once today's occurrence has already passed", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 0 } });
    const afterInstant = Date.UTC(2026, 5, 15, 12, 0, 0); // afternoon, well past 07:00 local
    const expected = resolveWallTime({ year: 2026, month: 6, day: 16, hour: 7, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("exactly-at-time: a reference instant exactly equal to today's occurrence is not treated as still ahead", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 0 } });
    const today = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 0 }, TIME_ZONE);
    const tomorrow = resolveWallTime({ year: 2026, month: 6, day: 16, hour: 7, minute: 0 }, TIME_ZONE);
    expect(today.status).toBe("exact");
    expect(tomorrow.status).toBe("exact");
    if (today.status !== "exact" || tomorrow.status !== "exact") return;

    const result = getNextOccurrence(definition, today.instant, TIME_ZONE);
    if (result.status === "occurrence") {
      expect(result.instant).toBe(tomorrow.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });
});

describe("getNextOccurrence — weekly (selected days / weekdays)", () => {
  it("crosses a week boundary: Sunday evening, Monday-only rule finds the very next day", () => {
    const definition = makeDefinition({ recurrence: { type: "weekly", days: ["mon"], hour: 9, minute: 0 } });
    const afterInstant = Date.UTC(SUNDAY.year, SUNDAY.month - 1, SUNDAY.day, 20, 0, 0);
    const expected = resolveWallTime({ ...MONDAY, hour: 9, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("weekdays (Mon-Fri) preset finds the next matching weekday, skipping the weekend", () => {
    const definition = makeDefinition({
      recurrence: { type: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], hour: 9, minute: 0 },
    });
    // Friday evening — the next weekday occurrence should be the following Monday.
    const friday = { year: 2026, month: 9, day: 18 };
    const afterInstant = Date.UTC(friday.year, friday.month - 1, friday.day, 22, 0, 0);
    const expected = resolveWallTime({ ...MONDAY, hour: 9, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });
});

describe("getNextOccurrence — relative", () => {
  it("returns the stored absolute target instant when still ahead", () => {
    const targetInstant = Date.UTC(2026, 8, 23, 12, 20, 0);
    const definition = makeDefinition({ kind: "reminder", label: "check the oven", recurrence: { type: "relative", targetInstant } });
    const result = getNextOccurrence(definition, targetInstant - 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "occurrence", instant: targetInstant, key: occurrenceKey(definition.id, targetInstant) });
  });

  it("returns none once the target instant has passed", () => {
    const targetInstant = Date.UTC(2026, 8, 23, 12, 0, 0);
    const definition = makeDefinition({ kind: "reminder", label: "check the oven", recurrence: { type: "relative", targetInstant } });
    const result = getNextOccurrence(definition, targetInstant + 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("is unaffected by which timeZone is passed — the target instant never consults timezone at all", () => {
    const targetInstant = Date.UTC(2026, 8, 23, 12, 0, 0);
    const definition = makeDefinition({ kind: "reminder", label: "call back", recurrence: { type: "relative", targetInstant } });
    const inLondon = getNextOccurrence(definition, targetInstant - 1000, "Europe/London");
    const inDubai = getNextOccurrence(definition, targetInstant - 1000, "Asia/Dubai");
    expect(inLondon).toEqual(inDubai);
  });
});

describe("getNextOccurrence — DST", () => {
  it("ambiguous fall-back: resolves to the earlier candidate, matching resolveWallTime's own sorted candidates[0]", () => {
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 10, day: 25 }, hour: 1, minute: 30 },
    });
    const expected = resolveWallTime({ year: 2026, month: 10, day: 25, hour: 1, minute: 30 }, "Europe/London");
    expect(expected.status).toBe("ambiguous");
    if (expected.status !== "ambiguous") return;

    const result = getNextOccurrence(definition, Date.UTC(2026, 9, 24, 0, 0, 0), "Europe/London");
    if (result.status === "occurrence") {
      expect(result.instant).toBe(expected.candidates[0].instant);
      expect(result.instant).toBeLessThan(expected.candidates[1].instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("nonexistent spring-forward: resolves to resolveWallTime's own transitionInstant (the skippedTo moment)", () => {
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 3, day: 29 }, hour: 1, minute: 30 },
    });
    const expected = resolveWallTime({ year: 2026, month: 3, day: 29, hour: 1, minute: 30 }, "Europe/London");
    expect(expected.status).toBe("nonexistent");
    if (expected.status !== "nonexistent") return;

    const result = getNextOccurrence(definition, Date.UTC(2026, 2, 28, 0, 0, 0), "Europe/London");
    if (result.status === "occurrence") {
      expect(result.instant).toBe(expected.transitionInstant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("recurring daily rule through an ambiguous fall-back date picks the earlier candidate too", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 1, minute: 30 } });
    const expected = resolveWallTime({ year: 2026, month: 10, day: 25, hour: 1, minute: 30 }, "Europe/London");
    expect(expected.status).toBe("ambiguous");
    if (expected.status !== "ambiguous") return;

    const afterInstant = Date.UTC(2026, 9, 24, 20, 0, 0); // evening of the 24th, before the transition
    const result = getNextOccurrence(definition, afterInstant, "Europe/London");
    if (result.status === "occurrence") {
      expect(result.instant).toBe(expected.candidates[0].instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("large non-1-hour transition (Pacific/Apia 2011 date-line jump) still resolves via the unmodified resolver, no fabricated 1-hour assumption", () => {
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2011, month: 12, day: 30 }, hour: 12, minute: 0 },
    });
    const expected = resolveWallTime({ year: 2011, month: 12, day: 30, hour: 12, minute: 0 }, "Pacific/Apia");
    expect(expected.status).toBe("nonexistent");
    if (expected.status !== "nonexistent") return;

    const result = getNextOccurrence(definition, Date.UTC(2011, 11, 29, 0, 0, 0), "Pacific/Apia");
    if (result.status === "occurrence") {
      expect(result.instant).toBe(expected.transitionInstant);
    } else {
      throw new Error("expected an occurrence");
    }
  });
});

describe("getMostRecentOccurrenceAtOrBefore", () => {
  it("finds today's already-passed occurrence", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 0 } });
    const referenceInstant = Date.UTC(2026, 5, 15, 12, 0, 0); // afternoon, after 07:00 local
    const expected = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getMostRecentOccurrenceAtOrBefore(definition, referenceInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("falls back to yesterday's occurrence when today's has not happened yet", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 20, minute: 0 } });
    const referenceInstant = Date.UTC(2026, 5, 15, 9, 0, 0); // morning, before 20:00 local
    const expected = resolveWallTime({ year: 2026, month: 6, day: 14, hour: 20, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getMostRecentOccurrenceAtOrBefore(definition, referenceInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("exactly-at-time: a reference instant exactly equal to an occurrence includes that occurrence (inclusive boundary)", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 0 } });
    const today = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 0 }, TIME_ZONE);
    expect(today.status).toBe("exact");
    if (today.status !== "exact") return;
    const result = getMostRecentOccurrenceAtOrBefore(definition, today.instant, TIME_ZONE);
    expect(result).toEqual({ status: "occurrence", instant: today.instant, key: occurrenceKey(definition.id, today.instant) });
  });

  it("weekly: finds last week's occurrence when this week's matching day has not happened yet", () => {
    const definition = makeDefinition({ recurrence: { type: "weekly", days: ["mon"], hour: 9, minute: 0 } });
    // Reference point: the following Sunday (before this cycle's Monday occurs).
    const nextSunday = { year: 2026, month: 9, day: 27 };
    const referenceInstant = Date.UTC(nextSunday.year, nextSunday.month - 1, nextSunday.day, 8, 0, 0);
    const expected = resolveWallTime({ ...MONDAY, hour: 9, minute: 0 }, TIME_ZONE);
    expect(expected.status).toBe("exact");
    const result = getMostRecentOccurrenceAtOrBefore(definition, referenceInstant, TIME_ZONE);
    if (result.status === "occurrence" && expected.status === "exact") {
      expect(result.instant).toBe(expected.instant);
    } else {
      throw new Error("expected an occurrence");
    }
  });

  it("once: returns none when the stored occurrence is still in the future", () => {
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 9, day: 24 }, hour: 14, minute: 0 },
    });
    const result = getMostRecentOccurrenceAtOrBefore(definition, Date.UTC(2026, 8, 20, 0, 0, 0), TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });
});

describe("creation-existence boundary (Phase 7B.1)", () => {
  it("getMostRecentOccurrenceAtOrBefore never returns an occurrence earlier than createdAt (daily)", () => {
    const createdAt = Date.UTC(2026, 5, 15, 14, 0, 0); // 15:00 local, after today's 07:30
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt });
    const result = getMostRecentOccurrenceAtOrBefore(definition, createdAt, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("getMostRecentOccurrenceAtOrBefore never returns an occurrence earlier than createdAt (weekly)", () => {
    const createdAt = Date.UTC(2026, 8, 18, 17, 0, 0); // Friday 18:00, after today's own 09:00 weekday slot
    const definition = makeDefinition({
      recurrence: { type: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], hour: 9, minute: 0 },
      createdAt,
    });
    const result = getMostRecentOccurrenceAtOrBefore(definition, createdAt, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("getNextOccurrence never returns an occurrence earlier than createdAt, even if afterInstant is itself earlier", () => {
    const createdAt = Date.UTC(2026, 5, 15, 14, 0, 0);
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt });
    // afterInstant is deliberately before createdAt — the floor must still hold.
    const afterInstant = Date.UTC(2026, 5, 15, 0, 0, 0);
    const tomorrow = resolveWallTime({ year: 2026, month: 6, day: 16, hour: 7, minute: 30 }, TIME_ZONE);
    expect(tomorrow.status).toBe("exact");
    if (tomorrow.status !== "exact") return;
    const result = getNextOccurrence(definition, afterInstant, TIME_ZONE);
    expect(result).toEqual({ status: "occurrence", instant: tomorrow.instant, key: occurrenceKey(definition.id, tomorrow.instant) });
  });

  it("exact tie: an occurrence at the exact same instant as createdAt is eligible (inclusive)", () => {
    const occurrence = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 30 }, TIME_ZONE);
    expect(occurrence.status).toBe("exact");
    if (occurrence.status !== "exact") return;
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt: occurrence.instant });
    const result = getMostRecentOccurrenceAtOrBefore(definition, occurrence.instant, TIME_ZONE);
    expect(result).toEqual({ status: "occurrence", instant: occurrence.instant, key: occurrenceKey(definition.id, occurrence.instant) });
  });

  it("a relative reminder's target before its own createdAt is never returned", () => {
    const createdAt = Date.UTC(2026, 8, 23, 12, 0, 0);
    const definition = makeDefinition({
      kind: "reminder",
      label: "stale",
      recurrence: { type: "relative", targetInstant: createdAt - 60_000 },
      createdAt,
    });
    expect(getMostRecentOccurrenceAtOrBefore(definition, createdAt + 60_000, TIME_ZONE)).toEqual({ status: "none" });
    expect(getNextOccurrence(definition, createdAt - 120_000, TIME_ZONE)).toEqual({ status: "none" });
  });

  it("a long-enabled recurring definition (createdAt long ago) still returns only the single most recent occurrence — the two guarantees coexist", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 0 }, createdAt: LONG_AGO });
    const now = Date.UTC(2026, 5, 15, 12, 0, 0);
    const result = getMostRecentOccurrenceAtOrBefore(definition, now, TIME_ZONE);
    expect(result.status).toBe("occurrence");
  });
});

describe("createScheduledItem", () => {
  const createdAt = Date.UTC(2026, 5, 15, 12, 0, 0);

  it("rejects an empty Reminder label", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "reminder", label: "   ", recurrence: { type: "daily", hour: 7, minute: 0 } },
      createdAt,
      TIME_ZONE,
    );
    expect(result).toEqual({ ok: false, reason: "empty-label" });
  });

  it("accepts an Alarm with no label", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "alarm", label: "", recurrence: { type: "daily", hour: 7, minute: 0 } },
      createdAt,
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects a structurally invalid recurrence rule", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "alarm", label: "", recurrence: { type: "daily", hour: 99, minute: 0 } },
      createdAt,
      TIME_ZONE,
    );
    expect(result).toEqual({ ok: false, reason: "invalid-recurrence" });
  });

  it("rejects a one-time occurrence that resolves before createdAt", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "alarm", label: "", recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 } },
      createdAt, // 12:00 — after the requested 07:00 that same day
      TIME_ZONE,
    );
    expect(result).toEqual({ ok: false, reason: "occurrence-before-creation" });
  });

  it("accepts a one-time occurrence that resolves at or after createdAt", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "alarm", label: "", recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 20, minute: 0 } },
      createdAt, // 12:00 — before the requested 20:00 that same day
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
  });

  it("rejects a relative target before createdAt", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "reminder", label: "call back", recurrence: { type: "relative", targetInstant: createdAt - 1 } },
      createdAt,
      TIME_ZONE,
    );
    expect(result).toEqual({ ok: false, reason: "occurrence-before-creation" });
  });

  it("accepts a relative target at or after createdAt", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "reminder", label: "call back", recurrence: { type: "relative", targetInstant: createdAt } },
      createdAt,
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
  });

  it("daily/weekly rules are always accepted at creation — no single occurrence to check against createdAt", () => {
    const daily = createScheduledItem({ id: "new-1", kind: "alarm", label: "", recurrence: { type: "daily", hour: 7, minute: 0 } }, createdAt, TIME_ZONE);
    const weekly = createScheduledItem(
      { id: "new-2", kind: "alarm", label: "", recurrence: { type: "weekly", days: ["mon"], hour: 7, minute: 0 } },
      createdAt,
      TIME_ZONE,
    );
    expect(daily.ok).toBe(true);
    expect(weekly.ok).toBe(true);
  });

  it("produces a canonical definition: createdAt baked in, lastHandledOccurrenceKey always null, sensible defaults", () => {
    const result = createScheduledItem(
      { id: "new-1", kind: "alarm", label: "  Wake up  ", recurrence: { type: "daily", hour: 7, minute: 0 } },
      createdAt,
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.definition).toEqual({
      id: "new-1",
      kind: "alarm",
      label: "Wake up",
      recurrence: { type: "daily", hour: 7, minute: 0 },
      enabled: true,
      soundId: undefined,
      ringDuration: undefined,
      notify: false,
      createdAt,
      scheduleEffectiveFrom: null,
      lastHandledOccurrenceKey: null,
    });
  });

  it("honours explicit enabled/notify/soundId/ringDuration overrides", () => {
    const result = createScheduledItem(
      {
        id: "new-1",
        kind: "alarm",
        label: "",
        recurrence: { type: "daily", hour: 7, minute: 0 },
        enabled: false,
        notify: true,
        soundId: "bell",
        ringDuration: "10s",
      },
      createdAt,
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.definition.enabled).toBe(false);
    expect(result.definition.notify).toBe(true);
    expect(result.definition.soundId).toBe("bell");
    expect(result.definition.ringDuration).toBe("10s");
  });

  it("a freshly created definition never surfaces a pre-creation occurrence as due/missed — the guarantee end to end", () => {
    // Regression coverage for the exact scenario Phase 7B.1 exists to fix:
    // Tuesday 15:00, user creates a daily 07:30 alarm — today's 07:30 must
    // not resolve as an occurrence at all.
    const created = createScheduledItem(
      { id: "new-1", kind: "alarm", label: "", recurrence: { type: "daily", hour: 7, minute: 30 } },
      createdAt, // 2026-06-15 12:00 local — after today's 07:30
      TIME_ZONE,
    );
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    const result = getMostRecentOccurrenceAtOrBefore(created.definition, createdAt, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });
});

describe("updateScheduledItem", () => {
  const original: ScheduledItemDefinition = {
    id: "existing-1",
    kind: "alarm",
    label: "Original label",
    recurrence: { type: "daily", hour: 7, minute: 30 },
    enabled: false, // deliberately false, to prove edit never touches it
    notify: false,
    createdAt: LONG_AGO,
    scheduleEffectiveFrom: null,
    lastHandledOccurrenceKey: "existing-1:123456",
  };

  it("preserves id, createdAt, enabled, and lastHandledOccurrenceKey unchanged", () => {
    const result = updateScheduledItem(
      original,
      { label: "New label", recurrence: { type: "daily", hour: 8, minute: 0 } },
      Date.UTC(2026, 5, 15, 12, 0, 0),
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.definition.id).toBe(original.id);
    expect(result.definition.createdAt).toBe(original.createdAt);
    expect(result.definition.enabled).toBe(original.enabled);
    expect(result.definition.lastHandledOccurrenceKey).toBe(original.lastHandledOccurrenceKey);
  });

  it("rejects an empty Reminder label", () => {
    const reminder = { ...original, kind: "reminder" as const, label: "call back" };
    const result = updateScheduledItem(reminder, { label: "   ", recurrence: reminder.recurrence }, Date.now(), TIME_ZONE);
    expect(result).toEqual({ ok: false, reason: "empty-label" });
  });

  it("rejects a structurally invalid recurrence rule", () => {
    const result = updateScheduledItem(
      original,
      { label: "x", recurrence: { type: "daily", hour: 99, minute: 0 } },
      Date.now(),
      TIME_ZONE,
    );
    expect(result).toEqual({ ok: false, reason: "invalid-recurrence" });
  });

  it("rejects an edited one-time occurrence that resolves before the edit instant", () => {
    const editedAt = Date.UTC(2026, 5, 15, 12, 0, 0);
    const result = updateScheduledItem(
      original,
      { label: "x", recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 } },
      editedAt, // 12:00 — after the requested 07:00 that same day
      TIME_ZONE,
    );
    expect(result).toEqual({ ok: false, reason: "occurrence-before-creation" });
  });

  it("accepts an edited one-time occurrence that resolves at or after the edit instant", () => {
    const editedAt = Date.UTC(2026, 5, 15, 12, 0, 0);
    const result = updateScheduledItem(
      original,
      { label: "x", recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 20, minute: 0 } },
      editedAt,
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
  });

  it("trims the label and applies sound/ring-duration/notify updates", () => {
    const result = updateScheduledItem(
      original,
      { label: "  Padded  ", recurrence: original.recurrence, soundId: "bell", ringDuration: "10s", notify: true },
      Date.now(),
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.definition.label).toBe("Padded");
    expect(result.definition.soundId).toBe("bell");
    expect(result.definition.ringDuration).toBe("10s");
    expect(result.definition.notify).toBe(true);
  });

  describe("scheduleEffectiveFrom (the edit-boundary fix)", () => {
    it("stays null when only the label/sound/ring-duration/notify change, recurrence untouched", () => {
      const result = updateScheduledItem(
        original,
        { label: "New label", recurrence: original.recurrence, soundId: "bell", notify: true },
        Date.UTC(2026, 5, 15, 12, 0, 0),
        TIME_ZONE,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.definition.scheduleEffectiveFrom).toBeNull();
    });

    it("stays null when the recurrence is re-submitted but is structurally identical", () => {
      const weekly: ScheduledItemDefinition = { ...original, recurrence: { type: "weekly", days: ["mon", "wed"], hour: 8, minute: 0 } };
      const result = updateScheduledItem(
        weekly,
        { label: weekly.label, recurrence: { type: "weekly", days: ["wed", "mon"], hour: 8, minute: 0 } }, // same days, different input order
        Date.UTC(2026, 5, 15, 12, 0, 0),
        TIME_ZONE,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.definition.scheduleEffectiveFrom).toBeNull();
    });

    it("is set to editedAt when the recurrence genuinely changes", () => {
      const editedAt = Date.UTC(2026, 5, 15, 12, 0, 0);
      const result = updateScheduledItem(
        original,
        { label: original.label, recurrence: { type: "daily", hour: 9, minute: 0 } },
        editedAt,
        TIME_ZONE,
      );
      expect(result.ok).toBe(true);
      if (!result.ok) return;
      expect(result.definition.scheduleEffectiveFrom).toBe(editedAt);
    });
  });

  it("a pure label-only edit (recurrence unchanged) preserves id/createdAt/lastHandledOccurrenceKey, leaves scheduleEffectiveFrom null, and persists the new label — the full Phase 7C1 required-checks matrix in one place", () => {
    const result = updateScheduledItem(
      original,
      { label: "Evening Test", recurrence: original.recurrence },
      Date.UTC(2026, 5, 15, 12, 0, 0),
      TIME_ZONE,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.definition.id).toBe(original.id);
    expect(result.definition.createdAt).toBe(original.createdAt);
    expect(result.definition.lastHandledOccurrenceKey).toBe(original.lastHandledOccurrenceKey);
    expect(result.definition.scheduleEffectiveFrom).toBeNull();
    expect(result.definition.label).toBe("Evening Test");
  });

  describe("scheduleEffectiveFrom (subsequent edits)", () => {
    it("moves forward on a second recurrence edit rather than keeping the first edit's instant", () => {
      const firstEdit = Date.UTC(2026, 5, 15, 12, 0, 0);
      const firstResult = updateScheduledItem(original, { label: "x", recurrence: { type: "daily", hour: 9, minute: 0 } }, firstEdit, TIME_ZONE);
      expect(firstResult.ok).toBe(true);
      if (!firstResult.ok) return;

      const secondEdit = Date.UTC(2026, 5, 16, 8, 0, 0);
      const secondResult = updateScheduledItem(
        firstResult.definition,
        { label: "x", recurrence: { type: "daily", hour: 10, minute: 0 } },
        secondEdit,
        TIME_ZONE,
      );
      expect(secondResult.ok).toBe(true);
      if (!secondResult.ok) return;
      expect(secondResult.definition.scheduleEffectiveFrom).toBe(secondEdit);
    });
  });

  describe("end-to-end: editing to an earlier time today must not immediately manufacture a Missed occurrence", () => {
    it("editing a daily alarm from 20:00 to 09:00 at 09:15 does not surface today's 09:00 as due or missed", () => {
      const editedAt = Date.UTC(2026, 5, 15, 8, 15, 0); // 09:15 local (BST, +60)
      const startingDefinition: ScheduledItemDefinition = {
        ...original,
        enabled: true,
        recurrence: { type: "daily", hour: 20, minute: 0 },
      };

      const edited = updateScheduledItem(startingDefinition, { label: "x", recurrence: { type: "daily", hour: 9, minute: 0 } }, editedAt, TIME_ZONE);
      expect(edited.ok).toBe(true);
      if (!edited.ok) return;

      const result = getMostRecentOccurrenceAtOrBefore(edited.definition, editedAt, TIME_ZONE);
      expect(result).toEqual({ status: "none" });
    });

    it("the same edited alarm correctly becomes due at tomorrow's 09:00", () => {
      const editedAt = Date.UTC(2026, 5, 15, 8, 15, 0);
      const startingDefinition: ScheduledItemDefinition = {
        ...original,
        enabled: true,
        recurrence: { type: "daily", hour: 20, minute: 0 },
      };
      const edited = updateScheduledItem(startingDefinition, { label: "x", recurrence: { type: "daily", hour: 9, minute: 0 } }, editedAt, TIME_ZONE);
      expect(edited.ok).toBe(true);
      if (!edited.ok) return;

      const tomorrow = resolveWallTime({ year: 2026, month: 6, day: 16, hour: 9, minute: 0 }, TIME_ZONE);
      expect(tomorrow.status).toBe("exact");
      if (tomorrow.status !== "exact") return;

      const result = getMostRecentOccurrenceAtOrBefore(edited.definition, tomorrow.instant, TIME_ZONE);
      expect(result).toEqual({ status: "occurrence", instant: tomorrow.instant, key: occurrenceKey(edited.definition.id, tomorrow.instant) });
    });
  });
});
