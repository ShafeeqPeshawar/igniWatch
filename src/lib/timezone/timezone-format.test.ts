import { describe, expect, it } from "vitest";
import {
  formatDifferenceLabel,
  formatUtcOffsetLabel,
  formatZoneDate,
  formatZoneTime,
  getDayRelationship,
  getDifferenceFromReferenceMinutes,
  getTimeZoneOffsetMinutes,
  getZoneAbbreviation,
  humanizeTimeZoneLabel,
  resolveStoredHourFormat,
} from "./timezone-format";

// A single fixed instant used across most formatting tests — literal, not
// "now". 2026-01-15T12:00:00Z is comfortably clear of any DST transition
// anywhere tested here.
const FIXED = Date.UTC(2026, 0, 15, 12, 0, 0);

describe("formatZoneTime", () => {
  const cases: ReadonlyArray<[string, string, string]> = [
    ["Europe/London", "12:00 PM", "12:00"],
    ["America/New_York", "7:00 AM", "07:00"],
    ["Asia/Dubai", "4:00 PM", "16:00"],
    ["Asia/Karachi", "5:00 PM", "17:00"],
    ["Asia/Kolkata", "5:30 PM", "17:30"],
    ["Asia/Tokyo", "9:00 PM", "21:00"],
    ["Australia/Sydney", "11:00 PM", "23:00"],
  ];

  it.each(cases)("formats %s correctly in both 12-hour and 24-hour form", (zone, expected12, expected24) => {
    expect(formatZoneTime(FIXED, zone, "12")).toBe(expected12);
    expect(formatZoneTime(FIXED, zone, "24")).toBe(expected24);
  });

  it("includes seconds only when requested", () => {
    const withoutSeconds = formatZoneTime(FIXED, "Europe/London", "24");
    const withSeconds = formatZoneTime(FIXED, "Europe/London", "24", true);
    expect(withoutSeconds).toBe("12:00");
    expect(withSeconds).toBe("12:00:00");
  });

  it("zero-pads 24-hour midnight correctly (never '24:xx')", () => {
    const midnightUtc = Date.UTC(2026, 0, 15, 0, 3, 0);
    expect(formatZoneTime(midnightUtc, "UTC", "24")).toBe("00:03");
  });
});

describe("formatZoneDate", () => {
  it("formats a full weekday/date reading, independent of hour format", () => {
    expect(formatZoneDate(FIXED, "Europe/London")).toBe("Thursday, January 15, 2026");
    expect(formatZoneDate(FIXED, "Asia/Tokyo")).toBe("Thursday, January 15, 2026");
  });

  it("reflects the target zone's own calendar date, not UTC's", () => {
    // 23:30 UTC on Jan 15 is already Jan 16 in Auckland.
    const lateUtc = Date.UTC(2026, 0, 15, 23, 30, 0);
    expect(formatZoneDate(lateUtc, "Pacific/Auckland")).toBe("Friday, January 16, 2026");
  });
});

describe("getTimeZoneOffsetMinutes / formatUtcOffsetLabel", () => {
  const cases: ReadonlyArray<[string, number, string]> = [
    ["Europe/London", 0, "UTC"],
    ["America/New_York", -300, "UTC-5"],
    ["Asia/Dubai", 240, "UTC+4"],
    ["Asia/Karachi", 300, "UTC+5"],
    ["Asia/Kolkata", 330, "UTC+5:30"],
    ["Asia/Tokyo", 540, "UTC+9"],
    ["Australia/Sydney", 660, "UTC+11"],
  ];

  it.each(cases)("computes %s's offset and label correctly", (zone, expectedMinutes, expectedLabel) => {
    const offset = getTimeZoneOffsetMinutes(zone, FIXED);
    expect(offset).toBe(expectedMinutes);
    expect(formatUtcOffsetLabel(offset)).toBe(expectedLabel);
  });

  it("supports half-hour offsets distinctly from whole-hour ones", () => {
    expect(formatUtcOffsetLabel(330)).toBe("UTC+5:30");
    expect(formatUtcOffsetLabel(-210)).toBe("UTC-3:30");
  });
});

describe("getZoneAbbreviation", () => {
  it("returns a real named abbreviation when the runtime provides one, and it changes across DST", () => {
    const winter = Date.UTC(2026, 0, 15, 12, 0, 0);
    const summer = Date.UTC(2026, 6, 15, 12, 0, 0);
    expect(getZoneAbbreviation(winter, "America/New_York")).toBe("EST");
    expect(getZoneAbbreviation(summer, "America/New_York")).toBe("EDT");
  });

  it("returns bare GMT for London's winter standard time (a genuine abbreviation, not a fallback)", () => {
    expect(getZoneAbbreviation(FIXED, "Europe/London")).toBe("GMT");
  });

  it("returns undefined rather than a fabricated abbreviation for zones only reporting a numeric offset", () => {
    // Asia/Karachi has no widely-recognized short name in this runtime's ICU data.
    expect(getZoneAbbreviation(FIXED, "Asia/Karachi")).toBeUndefined();
    expect(getZoneAbbreviation(FIXED, "Asia/Kolkata")).toBeUndefined();
  });
});

describe("getDayRelationship", () => {
  // 23:30 UTC, Jan 15 2026: London is still Jan 15; Auckland is already
  // Jan 16; Los Angeles is still Jan 15 (mid-morning).
  const lateUtc = Date.UTC(2026, 0, 15, 23, 30, 0);

  it("reports 'today' when the target's calendar date matches the reference's", () => {
    expect(getDayRelationship(lateUtc, "America/Los_Angeles", "Europe/London")).toBe("today");
  });

  it("reports 'tomorrow' when the target is one calendar day ahead of the reference", () => {
    expect(getDayRelationship(lateUtc, "Pacific/Auckland", "Europe/London")).toBe("tomorrow");
  });

  it("reports 'yesterday' when the target is one calendar day behind the reference", () => {
    expect(getDayRelationship(lateUtc, "America/Los_Angeles", "Pacific/Auckland")).toBe("yesterday");
  });

  it("reports 'today' when target and reference are the same zone", () => {
    expect(getDayRelationship(FIXED, "Europe/London", "Europe/London")).toBe("today");
  });

  it("degrades to 'other' rather than mislabeling a multi-day gap", () => {
    // Pacific/Kiritimati (UTC+14) and Pacific/Midway (UTC-11) are about as
    // far apart as any two real zones get; at this verified instant their
    // calendar dates are a full 2 days apart, which must not be reported
    // as "yesterday"/"tomorrow".
    const farUtc = Date.UTC(2026, 0, 15, 10, 0, 0);
    expect(getDayRelationship(farUtc, "Pacific/Kiritimati", "Pacific/Midway")).toBe("other");
  });
});

describe("getDifferenceFromReferenceMinutes / formatDifferenceLabel", () => {
  it("computes London vs Karachi as 5h ahead", () => {
    const diff = getDifferenceFromReferenceMinutes(FIXED, "Asia/Karachi", "Europe/London");
    expect(diff).toBe(300);
    expect(formatDifferenceLabel(diff)).toBe("5h ahead");
  });

  it("computes London vs New York as 5h behind", () => {
    const diff = getDifferenceFromReferenceMinutes(FIXED, "America/New_York", "Europe/London");
    expect(diff).toBe(-300);
    expect(formatDifferenceLabel(diff)).toBe("5h behind");
  });

  it("computes London vs Kolkata as a half-hour-inclusive 5h 30m ahead", () => {
    const diff = getDifferenceFromReferenceMinutes(FIXED, "Asia/Kolkata", "Europe/London");
    expect(diff).toBe(330);
    expect(formatDifferenceLabel(diff)).toBe("5h 30m ahead");
  });

  it("computes London vs Adelaide as 10h 30m ahead", () => {
    const diff = getDifferenceFromReferenceMinutes(FIXED, "Australia/Adelaide", "Europe/London");
    expect(diff).toBe(630);
    expect(formatDifferenceLabel(diff)).toBe("10h 30m ahead");
  });

  it("reports 'Same time' for a zero difference", () => {
    expect(formatDifferenceLabel(0)).toBe("Same time");
  });

  it("changes across DST — London vs Sydney narrows from 11h ahead in January to 9h ahead in July", () => {
    const winter = Date.UTC(2026, 0, 15, 12, 0, 0); // Southern-hemisphere summer, Northern winter
    const summer = Date.UTC(2026, 6, 15, 12, 0, 0); // Southern-hemisphere winter, Northern summer
    const winterDiff = getDifferenceFromReferenceMinutes(winter, "Australia/Sydney", "Europe/London");
    const summerDiff = getDifferenceFromReferenceMinutes(summer, "Australia/Sydney", "Europe/London");
    expect(winterDiff).toBe(660);
    expect(summerDiff).toBe(540);
    expect(formatDifferenceLabel(winterDiff)).toBe("11h ahead");
    expect(formatDifferenceLabel(summerDiff)).toBe("9h ahead");
  });
});

describe("DST correctness (no manual DST logic — proven by relying on Intl's own transition)", () => {
  it("Europe/London: offset changes from GMT to BST across the actual 2026 spring transition", () => {
    const beforeSpring = Date.UTC(2026, 2, 29, 0, 0, 0); // before the transition
    const afterSpring = Date.UTC(2026, 2, 29, 2, 0, 0); // after the transition
    expect(getTimeZoneOffsetMinutes("Europe/London", beforeSpring)).toBe(0);
    expect(getTimeZoneOffsetMinutes("Europe/London", afterSpring)).toBe(60);
  });

  it("Europe/London: offset changes from BST back to GMT across the actual 2026 autumn transition", () => {
    const beforeAutumn = Date.UTC(2026, 9, 25, 0, 0, 0);
    const afterAutumn = Date.UTC(2026, 9, 25, 2, 0, 0);
    expect(getTimeZoneOffsetMinutes("Europe/London", beforeAutumn)).toBe(60);
    expect(getTimeZoneOffsetMinutes("Europe/London", afterAutumn)).toBe(0);
  });

  it("America/New_York: offset changes from EST to EDT across the actual 2026 spring transition", () => {
    const beforeSpring = Date.UTC(2026, 2, 8, 6, 0, 0);
    const afterSpring = Date.UTC(2026, 2, 8, 8, 0, 0);
    expect(getTimeZoneOffsetMinutes("America/New_York", beforeSpring)).toBe(-300);
    expect(getTimeZoneOffsetMinutes("America/New_York", afterSpring)).toBe(-240);
  });

  it("America/New_York: offset changes from EDT back to EST across the actual 2026 autumn transition", () => {
    const beforeAutumn = Date.UTC(2026, 10, 1, 5, 0, 0);
    const afterAutumn = Date.UTC(2026, 10, 1, 7, 0, 0);
    expect(getTimeZoneOffsetMinutes("America/New_York", beforeAutumn)).toBe(-240);
    expect(getTimeZoneOffsetMinutes("America/New_York", afterAutumn)).toBe(-300);
  });
});

describe("humanizeTimeZoneLabel", () => {
  it("renders a two-segment zone as 'Region / City'", () => {
    expect(humanizeTimeZoneLabel("Europe/London")).toBe("Europe / London");
    expect(humanizeTimeZoneLabel("Asia/Kolkata")).toBe("Asia / Kolkata");
  });

  it("replaces underscores with spaces within a segment", () => {
    expect(humanizeTimeZoneLabel("America/New_York")).toBe("America / New York");
    expect(humanizeTimeZoneLabel("America/Argentina/Buenos_Aires")).toBe("America / Argentina / Buenos Aires");
  });

  it("leaves a single-segment zone (e.g. UTC) unchanged", () => {
    expect(humanizeTimeZoneLabel("UTC")).toBe("UTC");
  });
});

describe("resolveStoredHourFormat", () => {
  it("accepts a valid stored value as-is", () => {
    expect(resolveStoredHourFormat("12")).toBe("12");
    expect(resolveStoredHourFormat("24")).toBe("24");
  });

  it("falls back to the locale default for null/invalid stored values", () => {
    expect(["12", "24"]).toContain(resolveStoredHourFormat(null));
    expect(["12", "24"]).toContain(resolveStoredHourFormat("garbage"));
    expect(["12", "24"]).toContain(resolveStoredHourFormat(""));
  });
});
