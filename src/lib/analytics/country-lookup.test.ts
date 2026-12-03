import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  buildCountryDatabase,
  parseAddress,
  parseIPv4,
  parseIPv6,
  resolveCountryLookupConfig,
  resolveTrustedClientAddress,
} from "./country-lookup";

const fixture = (name: string) => readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", name), "utf8");
const lookup = (csv: string, address: string) => {
  const parsed = parseAddress(address);
  return parsed ? buildCountryDatabase(csv).lookup(parsed) : "unparsed";
};

describe("address parsing", () => {
  it("parses IPv4", () => {
    expect(parseIPv4("192.0.2.1")).toBe(3221225985);
    expect(parseIPv4("255.255.255.255")).toBe(0xffffffff);
    expect(parseIPv4("256.0.0.1")).toBeNull();
    expect(parseIPv4("1.2.3")).toBeNull();
  });

  it("parses IPv6 including :: and embedded IPv4", () => {
    expect(parseIPv6("::1")).toBe(BigInt(1));
    expect(parseIPv6("2001:db8::")).toBe(BigInt(0x20010db8) << BigInt(96));
    expect(parseIPv6("::ffff:192.0.2.1")).toBe((BigInt(0xffff) << BigInt(32)) | BigInt(3221225985));
    expect(parseIPv6("1:2:3:4:5:6:7:8")).toBe(BigInt("0x00010002000300040005000600070008"));
    expect(parseIPv6("1::2::3")).toBeNull();
    expect(parseIPv6("fe80::1%eth0")).toBeNull();
    expect(parseIPv6("12345::")).toBeNull();
  });

  it("normalizes client addresses: mapped IPv4, brackets, ports", () => {
    expect(parseAddress("::ffff:203.0.113.9")).toEqual({ family: 4, value: parseIPv4("203.0.113.9") });
    expect(parseAddress("203.0.113.9:51234")).toEqual({ family: 4, value: parseIPv4("203.0.113.9") });
    expect(parseAddress("[2001:db8::5]:443")).toEqual({ family: 6, value: parseIPv6("2001:db8::5") });
    expect(parseAddress("unknown")).toBeNull();
    expect(parseAddress("")).toBeNull();
  });
});

describe("country database (DB-IP format fixture)", () => {
  const csv = fixture("country-dbip.csv");

  it("loads IPv4 and IPv6 ranges, skipping comments, ZZ and malformed lines", () => {
    const db = buildCountryDatabase(csv);
    expect(db.ipv4Ranges).toBe(4);
    expect(db.ipv6Ranges).toBe(2);
  });

  it("finds the country at range edges and inside ranges", () => {
    expect(lookup(csv, "192.0.2.0")).toBe("AU");
    expect(lookup(csv, "192.0.2.255")).toBe("AU");
    expect(lookup(csv, "198.51.100.127")).toBe("PK");
    expect(lookup(csv, "198.51.100.128")).toBe("GB");
    expect(lookup(csv, "203.0.113.77")).toBe("US");
    expect(lookup(csv, "::ffff:203.0.113.77")).toBe("US");
    expect(lookup(csv, "2001:db8::abcd")).toBe("DE");
    expect(lookup(csv, "2001:db8:1:2::3")).toBe("JP");
  });

  it("returns null for unlisted, private and loopback addresses (counted as Unknown)", () => {
    expect(lookup(csv, "192.0.3.0")).toBeNull();
    expect(lookup(csv, "10.1.2.3")).toBeNull(); // listed as ZZ, which is skipped
    expect(lookup(csv, "127.0.0.1")).toBeNull();
    expect(lookup(csv, "::1")).toBeNull();
    expect(lookup(csv, "2001:db8:2::1")).toBeNull();
  });
});

describe("country database (IP2Location LITE numeric format fixture)", () => {
  const csv = fixture("country-ip2location.csv");

  it("reads decimal ranges and skips '-' rows", () => {
    const db = buildCountryDatabase(csv);
    expect(db.ipv4Ranges).toBe(4);
    expect(db.ipv6Ranges).toBe(1);
    expect(lookup(csv, "192.0.2.10")).toBe("AU");
    expect(lookup(csv, "198.51.100.200")).toBe("GB");
    expect(lookup(csv, "1.1.1.1")).toBeNull();
  });

  it("falls back to IPv4-mapped IPv6 ranges for an IPv4 address", () => {
    expect(lookup(csv, "100.64.0.9")).toBe("NZ");
  });

  it("refuses a file with no usable ranges", () => {
    expect(() => buildCountryDatabase("# nothing\nfoo,bar,baz\n")).toThrow(/No usable IP ranges/);
  });
});

describe("resolveCountryLookupConfig", () => {
  it("is off by default and unless explicitly 'on'", () => {
    expect(resolveCountryLookupConfig({})).toEqual({ enabled: false });
    expect(resolveCountryLookupConfig({ IGNIWATCH_ANALYTICS_COUNTRY: "true", IGNIWATCH_ANALYTICS_COUNTRY_DB: "/x.csv" })).toEqual({ enabled: false });
  });

  it("reads the database path, header and proxy hops, with safe defaults", () => {
    expect(resolveCountryLookupConfig({ IGNIWATCH_ANALYTICS_COUNTRY: "on", IGNIWATCH_ANALYTICS_COUNTRY_DB: " /srv/geo.csv " })).toEqual({
      enabled: true,
      databasePath: "/srv/geo.csv",
      clientIpHeader: "x-forwarded-for",
      trustedProxyHops: 1,
    });
    expect(
      resolveCountryLookupConfig({
        IGNIWATCH_ANALYTICS_COUNTRY: "ON",
        IGNIWATCH_ANALYTICS_CLIENT_IP_HEADER: "X-Real-IP",
        IGNIWATCH_ANALYTICS_TRUSTED_PROXY_HOPS: "2",
      }),
    ).toEqual({ enabled: true, databasePath: null, clientIpHeader: "x-real-ip", trustedProxyHops: 2 });
    const bad = resolveCountryLookupConfig({ IGNIWATCH_ANALYTICS_COUNTRY: "on", IGNIWATCH_ANALYTICS_CLIENT_IP_HEADER: "bad header!", IGNIWATCH_ANALYTICS_TRUSTED_PROXY_HOPS: "0" });
    expect(bad).toMatchObject({ clientIpHeader: "x-forwarded-for", trustedProxyHops: 1 });
  });
});

describe("resolveTrustedClientAddress", () => {
  it("takes the entry appended by the trusted proxy (rightmost by default), ignoring client-supplied entries", () => {
    // A client can prepend anything; the proxy appends the real address last.
    expect(resolveTrustedClientAddress("198.51.100.1, 203.0.113.9", 1)).toEqual(parseAddress("203.0.113.9"));
    expect(resolveTrustedClientAddress("198.51.100.1, 203.0.113.9, 10.0.0.2", 2)).toEqual(parseAddress("203.0.113.9"));
    expect(resolveTrustedClientAddress("203.0.113.9", 1)).toEqual(parseAddress("203.0.113.9"));
  });

  it("is null without a usable entry", () => {
    expect(resolveTrustedClientAddress(null, 1)).toBeNull();
    expect(resolveTrustedClientAddress("", 1)).toBeNull();
    expect(resolveTrustedClientAddress("203.0.113.9", 2)).toBeNull();
    expect(resolveTrustedClientAddress("garbage", 1)).toBeNull();
  });
});
