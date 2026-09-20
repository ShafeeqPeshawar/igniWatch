import { afterEach, describe, expect, it } from "vitest";
import { resolveLocalTimeZone } from "./resolve-local-timezone";

const OriginalDateTimeFormat = Intl.DateTimeFormat;

afterEach(() => {
  Intl.DateTimeFormat = OriginalDateTimeFormat;
});

describe("resolveLocalTimeZone", () => {
  it("returns a real, non-empty zone identifier from the actual runtime by default", () => {
    const zone = resolveLocalTimeZone();
    expect(typeof zone).toBe("string");
    expect(zone.length).toBeGreaterThan(0);
  });

  it("returns whatever IANA zone the runtime reports (e.g. Europe/London for a London-configured environment)", () => {
    // @ts-expect-error — test double standing in for the real constructor
    Intl.DateTimeFormat = function FakeDateTimeFormat() {
      return { resolvedOptions: () => ({ timeZone: "Europe/London" }) };
    };
    expect(resolveLocalTimeZone()).toBe("Europe/London");
  });

  it("is not hard-coded to any single zone — a different runtime value is reflected as-is", () => {
    // @ts-expect-error — test double
    Intl.DateTimeFormat = function FakeDateTimeFormat() {
      return { resolvedOptions: () => ({ timeZone: "Asia/Karachi" }) };
    };
    expect(resolveLocalTimeZone()).toBe("Asia/Karachi");
  });

  it("falls back to UTC when the runtime reports an empty string", () => {
    // @ts-expect-error — test double
    Intl.DateTimeFormat = function FakeDateTimeFormat() {
      return { resolvedOptions: () => ({ timeZone: "" }) };
    };
    expect(resolveLocalTimeZone()).toBe("UTC");
  });

  it("falls back to UTC when resolvedOptions() throws", () => {
    // @ts-expect-error — test double
    Intl.DateTimeFormat = function FakeDateTimeFormat() {
      return {
        resolvedOptions: () => {
          throw new Error("boom");
        },
      };
    };
    expect(resolveLocalTimeZone()).toBe("UTC");
  });

  it("falls back to UTC when constructing Intl.DateTimeFormat itself throws", () => {
    // @ts-expect-error — test double
    Intl.DateTimeFormat = function FakeDateTimeFormat() {
      throw new Error("boom");
    };
    expect(resolveLocalTimeZone()).toBe("UTC");
  });
});
