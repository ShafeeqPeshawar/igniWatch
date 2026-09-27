import { describe, expect, it } from "vitest";
import {
  formatRingingAnnouncement,
  formatRingingHeading,
  formatRingingOccurrenceTime,
  resolveActiveOccurrenceHeading,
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
