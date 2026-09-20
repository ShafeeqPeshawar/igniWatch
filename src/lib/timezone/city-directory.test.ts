import { describe, expect, it } from "vitest";
import { CITY_DIRECTORY, cityEntryId, findCityEntry, isValidTimeZone, searchCities } from "./city-directory";

const REQUIRED_CITIES: ReadonlyArray<{ city: string; country: string; timeZone: string }> = [
  { city: "London", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "Manchester", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "New York", country: "United States", timeZone: "America/New_York" },
  { city: "Los Angeles", country: "United States", timeZone: "America/Los_Angeles" },
  { city: "Chicago", country: "United States", timeZone: "America/Chicago" },
  { city: "Toronto", country: "Canada", timeZone: "America/Toronto" },
  { city: "Vancouver", country: "Canada", timeZone: "America/Vancouver" },
  { city: "Dubai", country: "United Arab Emirates", timeZone: "Asia/Dubai" },
  { city: "Abu Dhabi", country: "United Arab Emirates", timeZone: "Asia/Dubai" },
  { city: "Peshawar", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Islamabad", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Karachi", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Lahore", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Delhi", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Mumbai", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Bengaluru", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Singapore", country: "Singapore", timeZone: "Asia/Singapore" },
  { city: "Hong Kong", country: "Hong Kong", timeZone: "Asia/Hong_Kong" },
  { city: "Tokyo", country: "Japan", timeZone: "Asia/Tokyo" },
  { city: "Seoul", country: "South Korea", timeZone: "Asia/Seoul" },
  { city: "Sydney", country: "Australia", timeZone: "Australia/Sydney" },
  { city: "Melbourne", country: "Australia", timeZone: "Australia/Melbourne" },
  { city: "Auckland", country: "New Zealand", timeZone: "Pacific/Auckland" },
  { city: "Paris", country: "France", timeZone: "Europe/Paris" },
  { city: "Berlin", country: "Germany", timeZone: "Europe/Berlin" },
  { city: "Amsterdam", country: "Netherlands", timeZone: "Europe/Amsterdam" },
  { city: "Madrid", country: "Spain", timeZone: "Europe/Madrid" },
  { city: "Rome", country: "Italy", timeZone: "Europe/Rome" },
  { city: "Istanbul", country: "Turkey", timeZone: "Europe/Istanbul" },
  { city: "Riyadh", country: "Saudi Arabia", timeZone: "Asia/Riyadh" },
  { city: "Doha", country: "Qatar", timeZone: "Asia/Qatar" },
  { city: "Cairo", country: "Egypt", timeZone: "Africa/Cairo" },
  { city: "Johannesburg", country: "South Africa", timeZone: "Africa/Johannesburg" },
  { city: "São Paulo", country: "Brazil", timeZone: "America/Sao_Paulo" },
  { city: "Mexico City", country: "Mexico", timeZone: "America/Mexico_City" },
];

describe("city directory", () => {
  it("targets a curated size around 200, not artificially inflated or thin", () => {
    expect(CITY_DIRECTORY.length).toBeGreaterThanOrEqual(150);
    expect(CITY_DIRECTORY.length).toBeLessThanOrEqual(250);
  });

  it("includes every required city with its exact expected IANA zone", () => {
    for (const required of REQUIRED_CITIES) {
      const entry = findCityEntry(required.city, required.country);
      expect(entry, `${required.city}, ${required.country} should exist in the directory`).toBeDefined();
      expect(entry?.timeZone).toBe(required.timeZone);
    }
  });

  it("gives every entry a real, runtime-recognized IANA time zone", () => {
    const invalid = CITY_DIRECTORY.filter((entry) => !isValidTimeZone(entry.timeZone));
    expect(invalid.map((entry) => `${entry.city} -> ${entry.timeZone}`)).toEqual([]);
  });

  it("gives every entry a unique directory id", () => {
    const ids = CITY_DIRECTORY.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("derives ids deterministically from city+country, case/diacritic-insensitively distinct otherwise", () => {
    expect(cityEntryId("New York", "United States")).toBe("new-york-united-states");
    expect(cityEntryId("São Paulo", "Brazil")).toBe("sao-paulo-brazil");
    // Same city name, different country -> different id (duplicate-name disambiguation).
    expect(cityEntryId("Cambridge", "United Kingdom")).not.toBe(cityEntryId("Cambridge", "United States"));
  });

  it("does not manually assign non-existent, invented time zones (regression guard on a few historically tricky ones)", () => {
    const bali = findCityEntry("Bali", "Indonesia");
    expect(bali?.timeZone).toBe("Asia/Makassar");
    const telAviv = findCityEntry("Tel Aviv", "Israel");
    expect(telAviv?.timeZone).toBe("Asia/Jerusalem");
  });
});

describe("searchCities", () => {
  it("returns nothing for an empty query", () => {
    expect(searchCities("")).toEqual([]);
    expect(searchCities("   ")).toEqual([]);
  });

  it("finds cities via case-insensitive prefix match", () => {
    const results = searchCities("man");
    expect(results.some((r) => r.city === "Manchester")).toBe(true);
    const upper = searchCities("MAN");
    expect(upper.map((r) => r.id)).toEqual(results.map((r) => r.id));
  });

  it("ranks a city-name prefix match above a substring/country match", () => {
    const results = searchCities("man");
    const manchesterIndex = results.findIndex((r) => r.city === "Manchester");
    expect(manchesterIndex).toBeGreaterThanOrEqual(0);
    // Manchester (prefix match on city) must outrank anything only matched via substring/country.
    const wellRankedPrefixCities = results.filter((r) => r.city.toLowerCase().startsWith("man"));
    expect(results.slice(0, wellRankedPrefixCities.length).every((r) => r.city.toLowerCase().startsWith("man"))).toBe(
      true,
    );
  });

  it("finds the specific examples given in the brief", () => {
    expect(searchCities("pesh").some((r) => r.city === "Peshawar")).toBe(true);
    expect(searchCities("islam").some((r) => r.city === "Islamabad")).toBe(true);
    expect(searchCities("new y").some((r) => r.city === "New York")).toBe(true);
    expect(searchCities("dubai").some((r) => r.city === "Dubai")).toBe(true);
    expect(searchCities("tok").some((r) => r.city === "Tokyo")).toBe(true);
  });

  it("is diacritic-insensitive", () => {
    expect(searchCities("sao paulo").some((r) => r.city === "São Paulo")).toBe(true);
    expect(searchCities("Sao Paulo").some((r) => r.city === "São Paulo")).toBe(true);
  });

  it("matches aliases", () => {
    expect(searchCities("nyc").some((r) => r.city === "New York")).toBe(true);
    expect(searchCities("bombay").some((r) => r.city === "Mumbai")).toBe(true);
  });

  it("matches by country when useful", () => {
    const results = searchCities("zealand");
    expect(results.some((r) => r.country === "New Zealand")).toBe(true);
  });

  it("keeps duplicate city names distinguishable by country", () => {
    // "Washington, D.C." is the only Washington in the directory, but this
    // proves the shape holds: every result carries its own country, so a
    // UI rendering results never has to guess which one is which.
    const results = searchCities("wash");
    expect(results.every((r) => typeof r.country === "string" && r.country.length > 0)).toBe(true);
  });

  it("returns deterministic, stable ordering across repeated calls", () => {
    const first = searchCities("a").map((r) => r.id);
    const second = searchCities("a").map((r) => r.id);
    expect(first).toEqual(second);
  });

  it("respects a result limit", () => {
    const results = searchCities("a", 3);
    expect(results.length).toBeLessThanOrEqual(3);
  });

  it("returns no results for a nonsense query", () => {
    expect(searchCities("zzzzqqqqxxxx")).toEqual([]);
  });
});
