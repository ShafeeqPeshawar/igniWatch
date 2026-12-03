/**
 * Server-side country resolution for analytics events: reads the lookup
 * configuration, loads the local database once (lazily, on the first event
 * that needs it), and turns a request's trusted client address into a
 * country key. The address exists only in memory during the call.
 */
import { promises as fs } from "node:fs";
import { UNKNOWN_COUNTRY, type EventCountry } from "./analytics-model";
import {
  buildCountryDatabase,
  resolveCountryLookupConfig,
  resolveTrustedClientAddress,
  type CountryDatabase,
  type CountryLookupConfig,
} from "./country-lookup";

export type CountryLookupStatus = "off" | "on" | "unavailable";

type Holder = { config: CountryLookupConfig; database: Promise<CountryDatabase | null> | null; status: CountryLookupStatus };
type Scope = typeof globalThis & { __igniwatchCountryResolver?: Holder };

function holder(): Holder {
  const scope = globalThis as Scope;
  if (!scope.__igniwatchCountryResolver) {
    const config = resolveCountryLookupConfig(process.env);
    scope.__igniwatchCountryResolver = { config, database: null, status: config.enabled ? "on" : "off" };
  }
  return scope.__igniwatchCountryResolver;
}

function loadDatabase(h: Holder): Promise<CountryDatabase | null> {
  if (!h.config.enabled) return Promise.resolve(null);
  const path = h.config.databasePath;
  h.database ??= (async () => {
    if (!path) {
      h.status = "unavailable";
      console.error("[analytics] Country lookup is on but IGNIWATCH_ANALYTICS_COUNTRY_DB is not set; countries count as Unknown.");
      return null;
    }
    try {
      const database = buildCountryDatabase(await fs.readFile(path, "utf8"));
      h.status = "on";
      return database;
    } catch (error) {
      h.status = "unavailable";
      console.error(`[analytics] Country database ${path} could not be loaded (${error instanceof Error ? error.message : "error"}); countries count as Unknown.`);
      return null;
    }
  })();
  return h.database;
}

/**
 * The country for a request: null when lookup is off ("not recorded"),
 * else an ISO code, or UNKNOWN_COUNTRY when the database is unavailable,
 * the header is missing, or the address isn't listed.
 */
export async function resolveRequestCountry(headers: Headers): Promise<EventCountry> {
  const h = holder();
  if (!h.config.enabled) return null;
  const database = await loadDatabase(h);
  if (!database) return UNKNOWN_COUNTRY;
  const address = resolveTrustedClientAddress(headers.get(h.config.clientIpHeader), h.config.trustedProxyHops);
  return (address && database.lookup(address)) || UNKNOWN_COUNTRY;
}

/** For the dashboard: whether countries are being recorded. Loads the database if needed so the status is accurate. */
export async function getCountryLookupStatus(): Promise<CountryLookupStatus> {
  const h = holder();
  if (h.config.enabled) await loadDatabase(h);
  return h.status;
}
