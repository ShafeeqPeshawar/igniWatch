import { describe, expect, it } from "vitest";
import { findCityEntry } from "./city-directory";
import { LOCAL_SOURCE, createCitySource, resolveStoredSource, serializeSource } from "./converter-source";

const LONDON = findCityEntry("London", "United Kingdom")!;

describe("resolveStoredSource", () => {
  it("defaults to Local when nothing is stored", () => {
    expect(resolveStoredSource(null)).toEqual(LOCAL_SOURCE);
  });

  it("falls back to Local for malformed JSON", () => {
    expect(resolveStoredSource("{not valid")).toEqual(LOCAL_SOURCE);
  });

  it("falls back to Local for an unrecognized shape", () => {
    expect(resolveStoredSource(JSON.stringify({ totally: "wrong" }))).toEqual(LOCAL_SOURCE);
  });

  it("round-trips a valid Local selection", () => {
    expect(resolveStoredSource(serializeSource(LOCAL_SOURCE))).toEqual(LOCAL_SOURCE);
  });

  it("round-trips a valid city selection", () => {
    const source = createCitySource(LONDON);
    expect(resolveStoredSource(serializeSource(source))).toEqual(source);
  });

  it("falls back to Local for a stale/unknown cityId (directory no longer contains it)", () => {
    const raw = JSON.stringify({ kind: "city", cityId: "not-a-real-directory-id" });
    expect(resolveStoredSource(raw)).toEqual(LOCAL_SOURCE);
  });

  it("never persists a resolved zone string for Local — only the sentinel", () => {
    expect(serializeSource(LOCAL_SOURCE)).toBe(JSON.stringify({ kind: "local" }));
  });
});
