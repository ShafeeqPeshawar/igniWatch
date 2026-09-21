import { describe, expect, it } from "vitest";
import {
  MAX_SUPPORTED_YEAR,
  MIN_SUPPORTED_YEAR,
  currentWallTimeParts,
  findZoneTransition,
  resolveWallTime,
  type WallTimeParts,
} from "./wall-time";
import { formatZoneDate, formatZoneTime, getDayRelationship, getTimeZoneOffsetMinutes } from "./timezone-format";

// All expected values in this file were established independently of the
// implementation under test: by direct Intl offset sampling and/or a
// brute-force minute-by-minute scan of the actual wall-clock reading
// across the relevant window (never by running resolveWallTime itself and
// copying its output) — see the Phase 5C2 report for the exact commands
// used to derive each fixture below.

describe("resolveWallTime — normal exact times", () => {
  it.each<[string, WallTimeParts, string]>([
    ["Europe/London", { year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, "2026-06-15T11:00:00.000Z"],
    ["America/New_York", { year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, "2026-06-15T16:00:00.000Z"],
    ["Asia/Karachi", { year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, "2026-06-15T07:00:00.000Z"],
    ["Asia/Dubai", { year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, "2026-06-15T08:00:00.000Z"],
    ["Asia/Kolkata", { year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, "2026-06-15T06:30:00.000Z"],
    ["Asia/Kathmandu", { year: 2026, month: 6, day: 15, hour: 12, minute: 0 }, "2026-06-15T06:15:00.000Z"],
  ])("resolves %s summer-dated wall time to the verified instant", (zone, parts, expectedIso) => {
    const result = resolveWallTime(parts, zone);
    expect(result.status).toBe("exact");
    if (result.status === "exact") {
      expect(new Date(result.instant).toISOString()).toBe(expectedIso);
    }
  });

  it("resolves Europe/London winter wall time correctly (GMT, offset 0)", () => {
    const result = resolveWallTime({ year: 2026, month: 1, day: 15, hour: 12, minute: 0 }, "Europe/London");
    expect(result).toEqual({ status: "exact", instant: Date.UTC(2026, 0, 15, 12, 0, 0), offsetMinutes: 0 });
  });

  it("resolves America/New_York winter wall time correctly (EST, offset -300)", () => {
    const result = resolveWallTime({ year: 2026, month: 1, day: 15, hour: 12, minute: 0 }, "America/New_York");
    expect(result).toEqual({ status: "exact", instant: Date.UTC(2026, 0, 15, 17, 0, 0), offsetMinutes: -300 });
  });
});

describe("resolveWallTime — ambiguous (fall-back) times", () => {
  it("Europe/London 2026-10-25 01:30 has two independently-verified candidates", () => {
    const result = resolveWallTime({ year: 2026, month: 10, day: 25, hour: 1, minute: 30 }, "Europe/London");
    expect(result.status).toBe("ambiguous");
    if (result.status === "ambiguous") {
      expect(result.candidates).toEqual([
        { instant: Date.UTC(2026, 9, 25, 0, 30, 0), offsetMinutes: 60 },
        { instant: Date.UTC(2026, 9, 25, 1, 30, 0), offsetMinutes: 0 },
      ]);
    }
  });

  it("America/New_York 2026-11-01 01:30 has two independently-verified candidates", () => {
    const result = resolveWallTime({ year: 2026, month: 11, day: 1, hour: 1, minute: 30 }, "America/New_York");
    expect(result.status).toBe("ambiguous");
    if (result.status === "ambiguous") {
      expect(result.candidates).toEqual([
        { instant: Date.UTC(2026, 10, 1, 5, 30, 0), offsetMinutes: -240 },
        { instant: Date.UTC(2026, 10, 1, 6, 30, 0), offsetMinutes: -300 },
      ]);
    }
  });

  it("the domain layer never picks a default — both candidates are always returned", () => {
    const result = resolveWallTime({ year: 2026, month: 10, day: 25, hour: 1, minute: 30 }, "Europe/London");
    expect(result.status).toBe("ambiguous");
    if (result.status === "ambiguous") expect(result.candidates).toHaveLength(2);
  });
});

describe("resolveWallTime — nonexistent (spring-forward) times", () => {
  it("Europe/London 2026-03-29 01:30 is nonexistent; clocks skip 01:00 -> 02:00", () => {
    const result = resolveWallTime({ year: 2026, month: 3, day: 29, hour: 1, minute: 30 }, "Europe/London");
    expect(result.status).toBe("nonexistent");
    if (result.status === "nonexistent") {
      expect(result.offsetBeforeMinutes).toBe(0);
      expect(result.offsetAfterMinutes).toBe(60);
      expect(result.skippedFrom).toEqual({ year: 2026, month: 3, day: 29, hour: 1, minute: 0 });
      expect(result.skippedTo).toEqual({ year: 2026, month: 3, day: 29, hour: 2, minute: 0 });
    }
  });

  it("America/New_York 2026-03-08 02:30 is nonexistent; clocks skip 02:00 -> 03:00", () => {
    const result = resolveWallTime({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, "America/New_York");
    expect(result.status).toBe("nonexistent");
    if (result.status === "nonexistent") {
      expect(result.offsetBeforeMinutes).toBe(-300);
      expect(result.offsetAfterMinutes).toBe(-240);
      expect(result.skippedFrom).toEqual({ year: 2026, month: 3, day: 8, hour: 2, minute: 0 });
      expect(result.skippedTo).toEqual({ year: 2026, month: 3, day: 8, hour: 3, minute: 0 });
    }
  });

  it("does not silently normalize a nonexistent time to any nearby valid one", () => {
    const result = resolveWallTime({ year: 2026, month: 3, day: 29, hour: 1, minute: 30 }, "Europe/London");
    expect(result.status).not.toBe("exact");
  });
});

describe("resolveWallTime — non-1-hour DST transitions", () => {
  it("Australia/Lord_Howe observes a genuine 30-minute DST shift (verified directly against this runtime's Intl data, not assumed)", () => {
    // Independently confirmed via minute-by-minute Intl scan: the zone's
    // offset changes from +660 to +630 (a 30-minute shift, not the usual
    // 60) at this transition. If this runtime's ICU data ever changed
    // this rule, this assertion — not a hardcoded belief — would fail.
    const transition = findZoneTransition(
      "Australia/Lord_Howe",
      Date.UTC(2026, 3, 1),
      Date.UTC(2026, 4, 1),
    );
    expect(transition.offsetBeforeMinutes - transition.offsetAfterMinutes).toBe(30);
  });

  it("resolves an ambiguous wall time correctly across that 30-minute transition", () => {
    const result = resolveWallTime({ year: 2026, month: 4, day: 5, hour: 1, minute: 45 }, "Australia/Lord_Howe");
    expect(result.status).toBe("ambiguous");
    if (result.status === "ambiguous") {
      expect(result.candidates).toEqual([
        { instant: Date.UTC(2026, 3, 4, 14, 45, 0), offsetMinutes: 660 },
        { instant: Date.UTC(2026, 3, 4, 15, 15, 0), offsetMinutes: 630 },
      ]);
    }
  });
});

describe("resolveWallTime — large civil-time change (Pacific/Apia 2011 date-line jump)", () => {
  // Samoa (Pacific/Apia) skipped the entire calendar day of 2011-12-30,
  // moving from UTC-10 to UTC+14 (a 24-hour jump — the single largest
  // real transition found anywhere in this project's supported zones,
  // and the extreme case the +/-30h probe window was validated against).
  // 2011 is inside the supported range, so this must resolve correctly,
  // not merely be documented as out of scope.
  it("treats every wall-clock reading on the skipped day as nonexistent", () => {
    const samples: WallTimeParts[] = [
      { year: 2011, month: 12, day: 30, hour: 0, minute: 0 },
      { year: 2011, month: 12, day: 30, hour: 12, minute: 0 },
      { year: 2011, month: 12, day: 30, hour: 23, minute: 59 },
    ];
    for (const parts of samples) {
      const result = resolveWallTime(parts, "Pacific/Apia");
      expect(result.status).toBe("nonexistent");
    }
  });

  it("reports the actual 24-hour jump size, not a fabricated 1-hour default", () => {
    const result = resolveWallTime({ year: 2011, month: 12, day: 30, hour: 12, minute: 0 }, "Pacific/Apia");
    expect(result.status).toBe("nonexistent");
    if (result.status === "nonexistent") {
      expect(result.offsetAfterMinutes - result.offsetBeforeMinutes).toBe(1440);
      // The boundary reading using the pre-transition offset applied
      // exactly at the transition instant — reads naturally as "the
      // entire day of Dec 30 is skipped."
      expect(result.skippedFrom).toEqual({ year: 2011, month: 12, day: 30, hour: 0, minute: 0 });
      expect(result.skippedTo).toEqual({ year: 2011, month: 12, day: 31, hour: 0, minute: 0 });
    }
  });

  it("resolves ordinary wall times either side of the jump normally", () => {
    const before = resolveWallTime({ year: 2011, month: 12, day: 29, hour: 12, minute: 0 }, "Pacific/Apia");
    const after = resolveWallTime({ year: 2011, month: 12, day: 31, hour: 12, minute: 0 }, "Pacific/Apia");
    expect(before.status).toBe("exact");
    expect(after.status).toBe("exact");
  });
});

describe("resolveWallTime — non-DST zones stay simple", () => {
  it.each(["Asia/Karachi", "Asia/Dubai", "Asia/Kolkata"])(
    "%s has no DST transition at all across a full year — every wall time is exact",
    (zone) => {
      const jan = resolveWallTime({ year: 2026, month: 1, day: 15, hour: 12, minute: 0 }, zone);
      const jul = resolveWallTime({ year: 2026, month: 7, day: 15, hour: 12, minute: 0 }, zone);
      expect(jan.status).toBe("exact");
      expect(jul.status).toBe("exact");
      if (jan.status === "exact" && jul.status === "exact") {
        // A non-DST zone's offset must be identical in January and July —
        // proving the engine isn't assuming every zone has a DST season.
        expect(jan.offsetMinutes).toBe(jul.offsetMinutes);
      }
    },
  );
});

describe("resolveWallTime — wall-time validation", () => {
  it("accepts a valid leap-year date (2028-02-29)", () => {
    const result = resolveWallTime({ year: 2028, month: 2, day: 29, hour: 10, minute: 0 }, "UTC");
    expect(result.status).toBe("exact");
  });

  it("rejects Feb 29 on a non-leap year", () => {
    const result = resolveWallTime({ year: 2026, month: 2, day: 29, hour: 10, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "bad-date" });
  });

  it("rejects Feb 30 regardless of leap year", () => {
    const result = resolveWallTime({ year: 2028, month: 2, day: 30, hour: 10, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "bad-date" });
  });

  it("rejects an invalid month", () => {
    const result = resolveWallTime({ year: 2026, month: 13, day: 1, hour: 10, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "bad-date" });
  });

  it("rejects month 0", () => {
    const result = resolveWallTime({ year: 2026, month: 0, day: 10, hour: 10, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "bad-date" });
  });

  it("rejects hour 24", () => {
    const result = resolveWallTime({ year: 2026, month: 6, day: 1, hour: 24, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "bad-time" });
  });

  it("rejects minute 60", () => {
    const result = resolveWallTime({ year: 2026, month: 6, day: 1, hour: 10, minute: 60 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "bad-time" });
  });

  it("rejects a year below the supported range", () => {
    const result = resolveWallTime({ year: MIN_SUPPORTED_YEAR - 1, month: 6, day: 1, hour: 10, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "out-of-supported-range" });
  });

  it("rejects a year above the supported range", () => {
    const result = resolveWallTime({ year: MAX_SUPPORTED_YEAR + 1, month: 6, day: 1, hour: 10, minute: 0 }, "UTC");
    expect(result).toEqual({ status: "invalid", reason: "out-of-supported-range" });
  });

  it("accepts the exact boundary years", () => {
    expect(resolveWallTime({ year: MIN_SUPPORTED_YEAR, month: 6, day: 1, hour: 10, minute: 0 }, "UTC").status).toBe(
      "exact",
    );
    expect(resolveWallTime({ year: MAX_SUPPORTED_YEAR, month: 6, day: 1, hour: 10, minute: 0 }, "UTC").status).toBe(
      "exact",
    );
  });

  it("rejects an invalid IANA zone string", () => {
    const result = resolveWallTime({ year: 2026, month: 6, day: 1, hour: 10, minute: 0 }, "Not/A_Real_Zone");
    expect(result).toEqual({ status: "invalid", reason: "bad-zone" });
  });

  it("does not throw for any of the above — all are ordinary invalid results", () => {
    expect(() => resolveWallTime({ year: 2026, month: 2, day: 30, hour: 10, minute: 0 }, "UTC")).not.toThrow();
  });
});

describe("target conversion — resolved instant formatted across multiple zones", () => {
  it("London 2026-09-21 10:00 converts correctly to Karachi, Dubai, New York, and Tokyo", () => {
    const resolved = resolveWallTime({ year: 2026, month: 9, day: 21, hour: 10, minute: 0 }, "Europe/London");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(new Date(resolved.instant).toISOString()).toBe("2026-09-21T09:00:00.000Z");

    expect(formatZoneTime(resolved.instant, "Asia/Karachi", "24")).toBe("14:00");
    expect(formatZoneTime(resolved.instant, "Asia/Dubai", "24")).toBe("13:00");
    expect(formatZoneTime(resolved.instant, "America/New_York", "24")).toBe("05:00");
    expect(formatZoneTime(resolved.instant, "Asia/Tokyo", "24")).toBe("18:00");
  });

  it("New York -> London converts correctly", () => {
    const resolved = resolveWallTime({ year: 2026, month: 1, day: 15, hour: 9, minute: 0 }, "America/New_York");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(formatZoneTime(resolved.instant, "Europe/London", "24")).toBe("14:00");
  });

  it("Kolkata -> London converts correctly, including the half-hour offset", () => {
    const resolved = resolveWallTime({ year: 2026, month: 9, day: 21, hour: 15, minute: 0 }, "Asia/Kolkata");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(formatZoneTime(resolved.instant, "Europe/London", "24")).toBe("10:30");
  });

  it("Kathmandu -> New York converts correctly, including the 45-minute offset and a previous-day rollover", () => {
    const resolved = resolveWallTime({ year: 2026, month: 9, day: 21, hour: 9, minute: 0 }, "Asia/Kathmandu");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(formatZoneTime(resolved.instant, "America/New_York", "24")).toBe("23:15");
    expect(formatZoneDate(resolved.instant, "America/New_York")).toBe("Sunday, September 20, 2026");
    expect(getDayRelationship(resolved.instant, "America/New_York", "Asia/Kathmandu")).toBe("yesterday");
  });
});

describe("date rollover", () => {
  it("London late evening converts to Tokyo's next calendar day", () => {
    const resolved = resolveWallTime({ year: 2026, month: 9, day: 21, hour: 23, minute: 0 }, "Europe/London");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(formatZoneDate(resolved.instant, "Asia/Tokyo")).toBe("Tuesday, September 22, 2026");
    expect(getDayRelationship(resolved.instant, "Asia/Tokyo", "Europe/London")).toBe("tomorrow");
  });

  it("London early morning converts to New York's previous calendar day", () => {
    const resolved = resolveWallTime({ year: 2026, month: 9, day: 21, hour: 1, minute: 0 }, "Europe/London");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(formatZoneDate(resolved.instant, "America/New_York")).toBe("Sunday, September 20, 2026");
    expect(getDayRelationship(resolved.instant, "America/New_York", "Europe/London")).toBe("yesterday");
  });

  it("same calendar day reports neither previous nor next", () => {
    const resolved = resolveWallTime({ year: 2026, month: 9, day: 21, hour: 10, minute: 0 }, "Europe/London");
    expect(resolved.status).toBe("exact");
    if (resolved.status !== "exact") return;
    expect(getDayRelationship(resolved.instant, "Asia/Dubai", "Europe/London")).toBe("today");
  });
});

describe("currentWallTimeParts", () => {
  it("reads the correct wall-clock parts for a zone at a fixed instant", () => {
    expect(currentWallTimeParts("Europe/London", Date.UTC(2026, 5, 15, 11, 0, 0))).toEqual({
      year: 2026,
      month: 6,
      day: 15,
      hour: 12,
      minute: 0,
    });
    expect(currentWallTimeParts("Asia/Kolkata", Date.UTC(2026, 5, 15, 6, 30, 0))).toEqual({
      year: 2026,
      month: 6,
      day: 15,
      hour: 12,
      minute: 0,
    });
  });
});

describe("findZoneTransition", () => {
  it("locates the exact London spring-forward transition independently used elsewhere in this file", () => {
    const transition = findZoneTransition("Europe/London", Date.UTC(2026, 2, 29, 0, 0, 0), Date.UTC(2026, 2, 29, 3, 0, 0));
    expect(transition.offsetBeforeMinutes).toBe(0);
    expect(transition.offsetAfterMinutes).toBe(60);
    // Verified independently against the same real transition getTimeZoneOffsetMinutes already relies on.
    // (`=== 0` rather than `toBe(0)`: getTimeZoneOffsetMinutes can return
    // -0 for a tiny negative pre-rounding value, and +0 === -0 in JS even
    // though Vitest's toBe/Object.is treats them as distinct.)
    expect(getTimeZoneOffsetMinutes("Europe/London", transition.transitionInstant - 1000) === 0).toBe(true);
    expect(getTimeZoneOffsetMinutes("Europe/London", transition.transitionInstant)).toBe(60);
  });
});
