import { describe, expect, it } from "vitest";
import {
  formatRingingAnnouncement,
  formatRingingHeading,
  formatRingingOccurrenceTime,
  resolveActiveOccurrenceHeading,
  resolveActiveSurfaceAnnouncement,
  resolveActiveSurfaceHeading,
  resolveBulkActionLabel,
  resolveRingingDocumentTitle,
  ringingDismissButtonId,
  splitRingingTime,
} from "./ringing-presentation";
import type { ActiveOccurrence } from "./ringing-coordinator";

const TIME_ZONE = "Europe/London";
const INSTANT = Date.UTC(2026, 5, 15, 8, 0, 0); // 09:00 BST

function makeOccurrence(overrides: Partial<ActiveOccurrence> = {}): ActiveOccurrence {
  return {
    definitionId: "a",
    occurrenceKey: `a:${INSTANT}`,
    occurrenceInstant: INSTANT,
    kind: "alarm",
    label: "",
    soundId: "bell",
    ringDuration: "30s",
    notify: false,
    ...overrides,
  };
}

describe("formatRingingHeading", () => {
  it("reads as 'Alarm ringing' for one active occurrence", () => {
    expect(formatRingingHeading(1)).toBe("Alarm ringing");
  });

  it("reads as 'Alarm ringing' for zero (defensive — the surface itself never renders in this case)", () => {
    expect(formatRingingHeading(0)).toBe("Alarm ringing");
  });

  it("reads as 'N alarms ringing' for more than one", () => {
    expect(formatRingingHeading(2)).toBe("2 alarms ringing");
    expect(formatRingingHeading(5)).toBe("5 alarms ringing");
  });
});

describe("resolveActiveOccurrenceHeading (Phase 7E.2 — frozen per Phase 7E.1, single-occurrence only)", () => {
  it("reads 'Alarm ringing' for an Alarm — identical wording to formatRingingHeading(1)", () => {
    expect(resolveActiveOccurrenceHeading("alarm")).toBe("Alarm ringing");
    expect(resolveActiveOccurrenceHeading("alarm")).toBe(formatRingingHeading(1));
  });

  it("reads 'Reminder due' for a Reminder, never 'ringing'", () => {
    expect(resolveActiveOccurrenceHeading("reminder")).toBe("Reminder due");
    expect(resolveActiveOccurrenceHeading("reminder")).not.toContain("ringing");
  });

  it("does not affect formatRingingHeading's own multi-count behavior", () => {
    expect(formatRingingHeading(2)).toBe("2 alarms ringing");
  });
});

describe("resolveActiveSurfaceHeading (Phase 7E.4)", () => {
  it("a single Alarm reads 'Alarm ringing' — identical to resolveActiveOccurrenceHeading", () => {
    expect(resolveActiveSurfaceHeading([makeOccurrence({ kind: "alarm" })])).toBe("Alarm ringing");
  });

  it("a single Reminder reads 'Reminder due'", () => {
    expect(resolveActiveSurfaceHeading([makeOccurrence({ kind: "reminder" })])).toBe("Reminder due");
  });

  it("multiple Alarms read 'N alarms ringing' — byte-identical to formatRingingHeading's own multi-count text", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "a:2", kind: "alarm" })];
    expect(resolveActiveSurfaceHeading(occurrences)).toBe("2 alarms ringing");
    expect(resolveActiveSurfaceHeading(occurrences)).toBe(formatRingingHeading(2));
  });

  it("multiple Reminders read 'N reminders due'", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "r:1", kind: "reminder" }), makeOccurrence({ occurrenceKey: "r:2", kind: "reminder" })];
    expect(resolveActiveSurfaceHeading(occurrences)).toBe("2 reminders due");
  });

  it("a mixed set reads a kind-neutral count, never 'ringing' or 'due'", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "r:1", kind: "reminder" })];
    const heading = resolveActiveSurfaceHeading(occurrences);
    expect(heading).toBe("2 items active");
    expect(heading).not.toContain("ringing");
    expect(heading).not.toContain("due");
  });

  it("returns an empty string for zero occurrences", () => {
    expect(resolveActiveSurfaceHeading([])).toBe("");
  });
});

describe("resolveActiveSurfaceAnnouncement (Phase 7E.4)", () => {
  it("a single labeled Alarm announces 'Alarm ringing, <time>, <label>.'", () => {
    const occurrence = makeOccurrence({ kind: "alarm", label: "Morning Test" });
    expect(resolveActiveSurfaceAnnouncement([occurrence], TIME_ZONE, "24")).toBe("Alarm ringing, 09:00, Morning Test.");
  });

  it("a single Reminder announces 'Reminder due, <time>, <message>.' — never 'Alarm'", () => {
    const occurrence = makeOccurrence({ kind: "reminder", label: "Call John" });
    const announcement = resolveActiveSurfaceAnnouncement([occurrence], TIME_ZONE, "24");
    expect(announcement).toBe("Reminder due, 09:00, Call John.");
    expect(announcement).not.toContain("Alarm");
  });

  it("multiple occurrences collapse to the same text as resolveActiveSurfaceHeading", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "r:1", kind: "reminder" })];
    expect(resolveActiveSurfaceAnnouncement(occurrences, TIME_ZONE, "24")).toBe("2 items active.");
  });

  it("returns an empty string for zero occurrences", () => {
    expect(resolveActiveSurfaceAnnouncement([], TIME_ZONE, "24")).toBe("");
  });
});

describe("resolveRingingDocumentTitle (Phase 7E.4)", () => {
  it("an all-Alarm set (single) keeps the exact frozen title", () => {
    expect(resolveRingingDocumentTitle([makeOccurrence({ kind: "alarm" })])).toBe("Alarm ringing · igniWatch");
  });

  it("an all-Alarm set (multiple) is count-independent — identical title to a single Alarm", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "a:2", kind: "alarm" })];
    expect(resolveRingingDocumentTitle(occurrences)).toBe("Alarm ringing · igniWatch");
  });

  it("an all-Reminder set reads its own fixed title", () => {
    expect(resolveRingingDocumentTitle([makeOccurrence({ kind: "reminder" })])).toBe("Reminder due · igniWatch");
  });

  it("a mixed set reads a deterministic, truthful fallback title", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "r:1", kind: "reminder" })];
    expect(resolveRingingDocumentTitle(occurrences)).toBe("Alarm & Reminder active · igniWatch");
  });
});

describe("resolveBulkActionLabel (Phase 7E.4)", () => {
  it("an all-Alarm set keeps the exact frozen literal 'Dismiss All'", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "a:2", kind: "alarm" })];
    expect(resolveBulkActionLabel(occurrences)).toBe("Dismiss All");
  });

  it("an all-Reminder set reads 'Done all'", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "r:1", kind: "reminder" }), makeOccurrence({ occurrenceKey: "r:2", kind: "reminder" })];
    expect(resolveBulkActionLabel(occurrences)).toBe("Done all");
  });

  it("a mixed set reads a kind-neutral 'Clear all', never falsely implying all-Alarm or all-Reminder", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", kind: "alarm" }), makeOccurrence({ occurrenceKey: "r:1", kind: "reminder" })];
    const label = resolveBulkActionLabel(occurrences);
    expect(label).toBe("Clear all");
    expect(label).not.toBe("Dismiss All");
    expect(label).not.toBe("Done all");
  });
});

describe("formatRingingOccurrenceTime", () => {
  it("formats the occurrence's fixed instant per the 24h preference", () => {
    const occurrence = makeOccurrence();
    expect(formatRingingOccurrenceTime(occurrence, TIME_ZONE, "24")).toBe("09:00");
  });

  it("formats the occurrence's fixed instant per the 12h preference", () => {
    const occurrence = makeOccurrence();
    expect(formatRingingOccurrenceTime(occurrence, TIME_ZONE, "12")).toBe("9:00 AM");
  });
});

describe("formatRingingAnnouncement", () => {
  it("returns an empty string for no active occurrences", () => {
    expect(formatRingingAnnouncement([], TIME_ZONE, "24")).toBe("");
  });

  it("announces a single labeled occurrence with time and label", () => {
    const occurrence = makeOccurrence({ label: "Morning Test" });
    expect(formatRingingAnnouncement([occurrence], TIME_ZONE, "24")).toBe("Alarm ringing, 09:00, Morning Test.");
  });

  it("announces a single unlabeled occurrence with time only", () => {
    const occurrence = makeOccurrence({ label: "" });
    expect(formatRingingAnnouncement([occurrence], TIME_ZONE, "24")).toBe("Alarm ringing, 09:00.");
  });

  it("collapses multiple occurrences to a plain count, ignoring individual labels", () => {
    const occurrences = [makeOccurrence({ occurrenceKey: "a:1", label: "Morning" }), makeOccurrence({ occurrenceKey: "b:1", label: "Lunch" })];
    expect(formatRingingAnnouncement(occurrences, TIME_ZONE, "24")).toBe("2 alarms ringing.");
  });
});

describe("ringingDismissButtonId", () => {
  it("derives a stable, unique id from the occurrence key", () => {
    expect(ringingDismissButtonId("a:123456")).toBe("alarm-ringing-dismiss-a:123456");
  });

  it("produces different ids for different occurrence keys", () => {
    expect(ringingDismissButtonId("a:1")).not.toBe(ringingDismissButtonId("b:1"));
  });
});

describe("splitRingingTime", () => {
  it("splits a 12-hour formatted time into numeral and period", () => {
    expect(splitRingingTime("9:00 AM")).toEqual({ time: "9:00", period: "AM" });
    expect(splitRingingTime("6:15 PM")).toEqual({ time: "6:15", period: "PM" });
  });

  it("normalizes period casing", () => {
    expect(splitRingingTime("9:00 am")).toEqual({ time: "9:00", period: "AM" });
  });

  it("passes a 24-hour formatted time through unchanged, with no period", () => {
    expect(splitRingingTime("09:00")).toEqual({ time: "09:00", period: null });
  });

  it("passes through unchanged when the format is otherwise unrecognized", () => {
    expect(splitRingingTime("")).toEqual({ time: "", period: null });
  });
});
