import { describe, expect, it } from "vitest";
import { resolveWallTime } from "@/lib/timezone/wall-time";
import { GRACE_WINDOW_MS, resolveDueItems, resolveItemOccurrence } from "./due-resolution";
import { occurrenceKey } from "./occurrence";
import type { ScheduledItemDefinition } from "./scheduled-item";

const TIME_ZONE = "Europe/London";

// Fixed, deliberately far-past createdAt for every fixture in this file
// except the dedicated "creation boundary" describe block below — this
// keeps every pre-existing grace/missed/disabled test unaffected by the
// Phase 7B.1 creation-existence floor (none of these tests are about it).
const LONG_AGO = Date.UTC(2000, 0, 1);

function makeDefinition(overrides: Partial<ScheduledItemDefinition> = {}): ScheduledItemDefinition {
  return {
    id: "def-1",
    kind: "alarm",
    label: "",
    recurrence: { type: "daily", hour: 7, minute: 0 },
    enabled: true,
    notify: false,
    createdAt: LONG_AGO,
    scheduleEffectiveFrom: null,
    lastHandledOccurrenceKey: null,
    ...overrides,
  };
}

function occurrenceInstant(): number {
  const resolved = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 0 }, TIME_ZONE);
  if (resolved.status !== "exact") throw new Error("fixture expected to resolve exactly");
  return resolved.instant;
}

describe("resolveItemOccurrence — grace boundary semantics", () => {
  it("before the occurrence: none (a one-time item, the only recurrence type with a genuine 'no occurrence has happened yet' state)", () => {
    // A recurring (daily/weekly) rule always has *some* prior occurrence
    // extending backward in time by construction, so "before the
    // occurrence: none" is only meaningful for a once/relative item.
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 0 },
    });
    const instant = occurrenceInstant();
    const result = resolveItemOccurrence(definition, instant - 1, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("exactly at the occurrence instant: due", () => {
    const definition = makeDefinition();
    const instant = occurrenceInstant();
    const result = resolveItemOccurrence(definition, instant, TIME_ZONE);
    expect(result).toEqual({ status: "due", definition, occurrenceInstant: instant, occurrenceKey: occurrenceKey(definition.id, instant) });
  });

  it("inside the 5-minute grace window: due", () => {
    const definition = makeDefinition();
    const instant = occurrenceInstant();
    const result = resolveItemOccurrence(definition, instant + 2 * 60_000, TIME_ZONE);
    expect(result.status).toBe("due");
  });

  it("exactly at the grace boundary (now - occurrence === 5:00): still due, inclusive", () => {
    const definition = makeDefinition();
    const instant = occurrenceInstant();
    const result = resolveItemOccurrence(definition, instant + GRACE_WINDOW_MS, TIME_ZONE);
    expect(result.status).toBe("due");
  });

  it("just outside the grace boundary (now - occurrence === 5:00.001): missed", () => {
    const definition = makeDefinition();
    const instant = occurrenceInstant();
    const result = resolveItemOccurrence(definition, instant + GRACE_WINDOW_MS + 1, TIME_ZONE);
    expect(result).toEqual({ status: "missed", definition, occurrenceInstant: instant, occurrenceKey: occurrenceKey(definition.id, instant) });
  });

  it("well outside the grace window: missed", () => {
    const definition = makeDefinition();
    const instant = occurrenceInstant();
    const result = resolveItemOccurrence(definition, instant + 60 * 60_000, TIME_ZONE);
    expect(result.status).toBe("missed");
  });
});

describe("resolveItemOccurrence — already handled", () => {
  it("an occurrence whose key matches lastHandledOccurrenceKey is never due again", () => {
    const instant = occurrenceInstant();
    const definition = makeDefinition({ lastHandledOccurrenceKey: occurrenceKey("def-1", instant) });
    const result = resolveItemOccurrence(definition, instant + 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("an occurrence whose key matches lastHandledOccurrenceKey is never missed again", () => {
    const instant = occurrenceInstant();
    const definition = makeDefinition({ lastHandledOccurrenceKey: occurrenceKey("def-1", instant) });
    const result = resolveItemOccurrence(definition, instant + 60 * 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("a system-clock rollback cannot resurrect an already-handled occurrence: the key still matches after now decreases", () => {
    const instant = occurrenceInstant();
    const definition = makeDefinition({ lastHandledOccurrenceKey: occurrenceKey("def-1", instant) });
    // "now" rolls backward to just after the occurrence, still within what
    // would otherwise be the grace window — the handled key still blocks it.
    const rolledBackNow = instant + 60_000;
    const result = resolveItemOccurrence(definition, rolledBackNow, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });
});

describe("resolveItemOccurrence — disabled", () => {
  it("a disabled definition never becomes due, even well inside the grace window", () => {
    const instant = occurrenceInstant();
    const definition = makeDefinition({ enabled: false });
    const result = resolveItemOccurrence(definition, instant, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("a disabled definition never becomes missed", () => {
    const instant = occurrenceInstant();
    const definition = makeDefinition({ enabled: false });
    const result = resolveItemOccurrence(definition, instant + 60 * 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });
});

describe("resolveItemOccurrence — recurring items only ever surface the one relevant occurrence", () => {
  it("a daily alarm enabled for weeks while the app was closed surfaces only the most recent occurrence, not a backlog", () => {
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 0 } });
    // "now" is three weeks after the fixture instant — a naive unbounded
    // walk would have to consider ~21 historical occurrences; this must
    // still resolve in one bounded lookup to exactly one relevant result.
    const now = occurrenceInstant() + 21 * 24 * 60 * 60 * 1000 + 10 * 60_000; // 21 days + 10 minutes: outside the 5-minute grace window
    const result = resolveItemOccurrence(definition, now, TIME_ZONE);
    expect(result.status).toBe("missed");
    if (result.status === "missed") {
      // The surfaced occurrence is the most recent day's, not the original
      // three-week-old fixture instant.
      expect(result.occurrenceInstant).toBeGreaterThan(occurrenceInstant());
    }
  });
});

describe("resolveItemOccurrence — creation-existence boundary (Phase 7B.1)", () => {
  it("a daily alarm created after today's scheduled time does not become Missed today", () => {
    // Mirrors the worked example: Tuesday 15:00, user creates a daily 07:30
    // alarm — today's 07:30 already passed before the alarm existed.
    const createdAt = Date.UTC(2026, 5, 15, 14, 0, 0); // 15:00 local (BST, +60)
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt });
    const result = resolveItemOccurrence(definition, createdAt, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("that same daily alarm's next occurrence is tomorrow, and it correctly becomes Due then", () => {
    const createdAt = Date.UTC(2026, 5, 15, 14, 0, 0);
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt });
    const tomorrow = resolveWallTime({ year: 2026, month: 6, day: 16, hour: 7, minute: 30 }, TIME_ZONE);
    expect(tomorrow.status).toBe("exact");
    if (tomorrow.status !== "exact") return;
    const result = resolveItemOccurrence(definition, tomorrow.instant, TIME_ZONE);
    expect(result.status).toBe("due");
    if (result.status === "due") expect(result.occurrenceInstant).toBe(tomorrow.instant);
  });

  it("a weekday (Mon-Fri) alarm created after today's scheduled time does not become Missed", () => {
    // Friday 18:00, user creates a Mon-Fri 09:00 alarm — today's 09:00 already passed.
    const friday18 = Date.UTC(2026, 8, 18, 17, 0, 0); // 2026-09-18 is a Friday (see occurrence.test.ts), 18:00 BST
    const definition = makeDefinition({
      recurrence: { type: "weekly", days: ["mon", "tue", "wed", "thu", "fri"], hour: 9, minute: 0 },
      createdAt: friday18,
    });
    const result = resolveItemOccurrence(definition, friday18, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("a selected-days (Mon/Wed/Fri) alarm never resolves an occurrence before its own createdAt", () => {
    const createdAt = Date.UTC(2026, 8, 18, 17, 0, 0); // Friday 18:00 — after that day's own 09:00 Mon/Wed/Fri slot
    const definition = makeDefinition({
      recurrence: { type: "weekly", days: ["mon", "wed", "fri"], hour: 9, minute: 0 },
      createdAt,
    });
    // Queried the same day, right at creation — without the createdAt
    // floor, the backward search would otherwise walk back through every
    // Mon/Wed/Fri within the bounded 8-day window and still find nothing
    // but pre-creation occurrences, all of which must be rejected.
    const result = resolveItemOccurrence(definition, createdAt, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("a recurring item created earlier the same day correctly becomes Due at its scheduled time", () => {
    const createdAt = Date.UTC(2026, 5, 15, 5, 0, 0); // 06:00 local, before the 07:30 rule
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt });
    const occurrence = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 30 }, TIME_ZONE);
    expect(occurrence.status).toBe("exact");
    if (occurrence.status !== "exact") return;
    const result = resolveItemOccurrence(definition, occurrence.instant, TIME_ZONE);
    expect(result.status).toBe("due");
  });

  it("exact creation boundary: an occurrence at the exact same instant as createdAt is eligible (inclusive)", () => {
    const occurrence = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 7, minute: 30 }, TIME_ZONE);
    expect(occurrence.status).toBe("exact");
    if (occurrence.status !== "exact") return;
    const definition = makeDefinition({ recurrence: { type: "daily", hour: 7, minute: 30 }, createdAt: occurrence.instant });
    const result = resolveItemOccurrence(definition, occurrence.instant, TIME_ZONE);
    expect(result.status).toBe("due");
    if (result.status === "due") expect(result.occurrenceInstant).toBe(occurrence.instant);
  });

  it("a one-time item's occurrence before its own createdAt never becomes due or missed", () => {
    const createdAt = Date.UTC(2026, 5, 20, 0, 0, 0);
    const definition = makeDefinition({
      recurrence: { type: "once", date: { year: 2026, month: 6, day: 15 }, hour: 7, minute: 30 },
      createdAt,
    });
    const result = resolveItemOccurrence(definition, createdAt + 60 * 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });

  it("a relative reminder's target before its own createdAt never becomes due or missed", () => {
    const createdAt = Date.UTC(2026, 5, 20, 0, 0, 0);
    const definition = makeDefinition({
      kind: "reminder",
      label: "stale reminder",
      recurrence: { type: "relative", targetInstant: createdAt - 60_000 },
      createdAt,
    });
    const result = resolveItemOccurrence(definition, createdAt + 60_000, TIME_ZONE);
    expect(result).toEqual({ status: "none" });
  });
});

describe("resolveDueItems", () => {
  it("partitions multiple definitions into due and missed", () => {
    const instant = occurrenceInstant();
    const dueDefinition = makeDefinition({ id: "due-1" });
    const missedDefinition = makeDefinition({ id: "missed-1", recurrence: { type: "daily", hour: 6, minute: 0 } });

    const missedInstant = resolveWallTime({ year: 2026, month: 6, day: 15, hour: 6, minute: 0 }, TIME_ZONE);
    expect(missedInstant.status).toBe("exact");
    if (missedInstant.status !== "exact") return;

    const now = instant; // exactly due-1's occurrence; well past missed-1's (an hour earlier) + grace
    const result = resolveDueItems([dueDefinition, missedDefinition], now, TIME_ZONE);

    expect(result.due.map((r) => (r.status === "due" ? r.definition.id : null))).toEqual(["due-1"]);
    expect(result.missed.map((r) => (r.status === "missed" ? r.definition.id : null))).toEqual(["missed-1"]);
  });

  it("definitions resolving to none are absent from both lists", () => {
    const definition = makeDefinition({ enabled: false });
    const result = resolveDueItems([definition], occurrenceInstant(), TIME_ZONE);
    expect(result.due).toEqual([]);
    expect(result.missed).toEqual([]);
  });

  it("an empty definitions list produces empty results", () => {
    const result = resolveDueItems([], Date.now(), TIME_ZONE);
    expect(result).toEqual({ due: [], missed: [] });
  });
});
