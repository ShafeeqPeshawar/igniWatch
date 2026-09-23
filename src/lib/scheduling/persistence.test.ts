import { describe, expect, it } from "vitest";
import {
  SCHEDULED_ITEMS_SCHEMA_VERSION,
  resolveStoredScheduledItems,
  serializeScheduledItems,
} from "./persistence";
import type { ScheduledItemDefinition } from "./scheduled-item";

const validAlarm: ScheduledItemDefinition = {
  id: "alarm-1",
  kind: "alarm",
  label: "",
  recurrence: { type: "daily", hour: 7, minute: 30 },
  enabled: true,
  notify: false,
  createdAt: Date.UTC(2000, 0, 1),
  scheduleEffectiveFrom: null,
  lastHandledOccurrenceKey: null,
};

const validReminder: ScheduledItemDefinition = {
  id: "reminder-1",
  kind: "reminder",
  label: "Join the meeting",
  recurrence: { type: "relative", targetInstant: Date.UTC(2026, 8, 23, 12, 20, 0) },
  enabled: true,
  soundId: "chime",
  ringDuration: "10s",
  notify: true,
  createdAt: Date.UTC(2026, 8, 23, 12, 0, 0),
  scheduleEffectiveFrom: null,
  lastHandledOccurrenceKey: "reminder-1:1758622800000",
};

describe("resolveStoredScheduledItems — round trip", () => {
  it("round-trips a list of valid items unchanged", () => {
    const serialized = serializeScheduledItems([validAlarm, validReminder]);
    expect(resolveStoredScheduledItems(serialized)).toEqual([validAlarm, validReminder]);
  });

  it("round-trips an empty list", () => {
    expect(resolveStoredScheduledItems(serializeScheduledItems([]))).toEqual([]);
  });

  it("never stored (null) resolves to an empty list — no example seeding", () => {
    expect(resolveStoredScheduledItems(null)).toEqual([]);
  });

  it("an intentionally empty stored payload also resolves to an empty list", () => {
    expect(resolveStoredScheduledItems(serializeScheduledItems([]))).toEqual([]);
  });
});

describe("resolveStoredScheduledItems — malformed payload safety", () => {
  it("invalid JSON falls back to an empty list, never throws", () => {
    expect(() => resolveStoredScheduledItems("{not json")).not.toThrow();
    expect(resolveStoredScheduledItems("{not json")).toEqual([]);
  });

  it("a non-object payload falls back to an empty list", () => {
    expect(resolveStoredScheduledItems("42")).toEqual([]);
    expect(resolveStoredScheduledItems('"a string"')).toEqual([]);
    expect(resolveStoredScheduledItems("null")).toEqual([]);
  });

  it("wrong version falls back to an empty list rather than trusting stale/future data", () => {
    const payload = JSON.stringify({ version: 999, items: [validAlarm] });
    expect(resolveStoredScheduledItems(payload)).toEqual([]);
  });

  it("missing version falls back to an empty list", () => {
    const payload = JSON.stringify({ items: [validAlarm] });
    expect(resolveStoredScheduledItems(payload)).toEqual([]);
  });

  it("a non-array items field falls back to an empty list", () => {
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: "not-an-array" });
    expect(resolveStoredScheduledItems(payload)).toEqual([]);
  });
});

describe("resolveStoredScheduledItems — individual malformed items are dropped, valid ones survive", () => {
  it("drops an item with an unknown recurrence discriminator, keeps the rest", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [validAlarm, { ...validReminder, recurrence: { type: "monthly", day: 1, hour: 9, minute: 0 } }],
    });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("drops an item with an invalid calendar date (e.g. February 31), keeps the rest", () => {
    const badOnce: ScheduledItemDefinition = {
      ...validAlarm,
      id: "bad-once",
      recurrence: { type: "once", date: { year: 2026, month: 2, day: 31 }, hour: 9, minute: 0 },
    };
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [validAlarm, badOnce] });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("drops an item with an invalid hour/minute, keeps the rest", () => {
    const badTime: ScheduledItemDefinition = { ...validAlarm, id: "bad-time", recurrence: { type: "daily", hour: 99, minute: 0 } };
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [validAlarm, badTime] });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("drops a Reminder with an empty label, keeps the rest", () => {
    const emptyReminder = { ...validReminder, id: "empty-reminder", label: "   " };
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [validAlarm, emptyReminder] });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("drops an item missing a required id, keeps the rest", () => {
    const withoutId = {
      kind: validAlarm.kind,
      label: validAlarm.label,
      recurrence: validAlarm.recurrence,
      enabled: validAlarm.enabled,
      notify: validAlarm.notify,
      createdAt: validAlarm.createdAt,
      lastHandledOccurrenceKey: validAlarm.lastHandledOccurrenceKey,
    };
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [validAlarm, withoutId] });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("drops an item with an unrecognized kind, keeps the rest", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [validAlarm, { ...validReminder, kind: "task" }],
    });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("filters an invalid weekday out of a selected-days array, keeping the item if a valid day remains", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validAlarm, id: "weekly-1", recurrence: { type: "weekly", days: ["mon", "notaday", "wed"], hour: 8, minute: 0 } }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result).toHaveLength(1);
    expect(result[0].recurrence).toEqual({ type: "weekly", days: ["mon", "wed"], hour: 8, minute: 0 });
  });

  it("drops a weekly item whose entire selected-days array is invalid (empty after filtering)", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [validAlarm, { ...validAlarm, id: "weekly-bad", recurrence: { type: "weekly", days: ["notaday", 5, null], hour: 8, minute: 0 } }],
    });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("a malformed lastHandledOccurrenceKey falls back to null rather than dropping the item", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validAlarm, lastHandledOccurrenceKey: 12345 }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result).toHaveLength(1);
    expect(result[0].lastHandledOccurrenceKey).toBeNull();
  });

  it("an invalid soundId/ringDuration override falls back to undefined rather than dropping the item", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validAlarm, soundId: "not-a-real-sound", ringDuration: "5 minutes" }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result).toHaveLength(1);
    expect(result[0].soundId).toBeUndefined();
    expect(result[0].ringDuration).toBeUndefined();
  });
});

describe("resolveStoredScheduledItems — duplicate IDs", () => {
  it("keeps the first occurrence and drops later duplicates, deterministically", () => {
    const second = { ...validAlarm, recurrence: { type: "daily" as const, hour: 9, minute: 0 } };
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [validAlarm, second] });
    const result = resolveStoredScheduledItems(payload);
    expect(result).toHaveLength(1);
    expect(result[0]).toEqual(validAlarm);
  });
});

describe("resolveStoredScheduledItems — canonicalization", () => {
  it("normalizes an unsorted, duplicate-containing weekly days array into canonical order", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validAlarm, recurrence: { type: "weekly", days: ["fri", "mon", "fri", "wed"], hour: 8, minute: 0 } }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result[0].recurrence).toEqual({ type: "weekly", days: ["mon", "wed", "fri"], hour: 8, minute: 0 });
  });

  it("trims a stored label and rejects a whitespace-only Reminder label", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validReminder, label: "  Padded label  " }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result[0].label).toBe("Padded label");
  });

  it("enabled/notify fall back to false for anything other than the literal boolean true", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validAlarm, enabled: "yes", notify: 1 }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result[0].enabled).toBe(false);
    expect(result[0].notify).toBe(false);
  });
});

describe("resolveStoredScheduledItems — createdAt (Phase 7B.1)", () => {
  it("round-trips createdAt unchanged", () => {
    const serialized = serializeScheduledItems([validAlarm]);
    const result = resolveStoredScheduledItems(serialized);
    expect(result[0].createdAt).toBe(validAlarm.createdAt);
  });

  it("a missing createdAt drops only that item — valid siblings survive", () => {
    const { createdAt: _omit, ...withoutCreatedAt } = validReminder;
    void _omit;
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [validAlarm, withoutCreatedAt] });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("a non-finite createdAt drops only that item — valid siblings survive", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [validAlarm, { ...validReminder, createdAt: "not-a-number" }],
    });
    expect(resolveStoredScheduledItems(payload)).toEqual([validAlarm]);
  });

  it("the schema stays version 1 — createdAt was added directly to v1, not via a migration, since Phase 7B has never shipped", () => {
    expect(SCHEDULED_ITEMS_SCHEMA_VERSION).toBe(1);
  });
});

describe("resolveStoredScheduledItems — scheduleEffectiveFrom (Phase 7C1)", () => {
  it("round-trips a real scheduleEffectiveFrom unchanged", () => {
    const edited = { ...validAlarm, scheduleEffectiveFrom: Date.UTC(2026, 5, 15, 9, 0, 0) };
    const result = resolveStoredScheduledItems(serializeScheduledItems([edited]));
    expect(result[0].scheduleEffectiveFrom).toBe(edited.scheduleEffectiveFrom);
  });

  it("a missing scheduleEffectiveFrom falls back to null — the ordinary never-edited case, not dropped", () => {
    const { scheduleEffectiveFrom: _omit, ...withoutField } = validAlarm;
    void _omit;
    const payload = JSON.stringify({ version: SCHEDULED_ITEMS_SCHEMA_VERSION, items: [withoutField] });
    const result = resolveStoredScheduledItems(payload);
    expect(result).toHaveLength(1);
    expect(result[0].scheduleEffectiveFrom).toBeNull();
  });

  it("a non-finite scheduleEffectiveFrom falls back to null rather than dropping the item", () => {
    const payload = JSON.stringify({
      version: SCHEDULED_ITEMS_SCHEMA_VERSION,
      items: [{ ...validAlarm, scheduleEffectiveFrom: "not-a-number" }],
    });
    const result = resolveStoredScheduledItems(payload);
    expect(result).toHaveLength(1);
    expect(result[0].scheduleEffectiveFrom).toBeNull();
  });
});
