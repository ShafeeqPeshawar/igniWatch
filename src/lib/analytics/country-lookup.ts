/**
 * Local IP → country lookup for owner analytics. Pure, no I/O: the caller
 * supplies the database text. There is no network access and no external
 * per-request service.
 *
 * Database format: a CSV of address ranges, one per line,
 * `start,end,COUNTRY[,...]`. Fields may be quoted. Both common free country
 * databases load unchanged:
 * - DB-IP "IP to Country Lite" (`dbip-country-lite-*.csv`): IP strings,
 *   IPv4 and IPv6, e.g. `1.0.0.0,1.0.0.255,AU`.
 * - IP2Location LITE DB1 (`IP2LOCATION-LITE-DB1.CSV` / `.IPV6.CSV`):
 *   decimal integers, e.g. `"16777216","16777471","AU","Australia"`.
 * Lines whose country isn't a two-letter code ("-", "ZZ", headers,
 * comments) are skipped.
 *
 * Addresses are only looked up, never stored or logged. A miss (private,
 * reserved or unlisted address) is null, which callers record as Unknown.
 */

const MAX_IPV4 = BigInt(0xffffffff);

/** Parses dotted IPv4 to an unsigned 32-bit number, or null. */
export function parseIPv4(text: string): number | null {
  const parts = text.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number(part);
    if (n > 255) return null;
    value = value * 256 + n;
  }
  return value;
}

/** Parses an IPv6 address (with "::" and embedded IPv4) to a 128-bit bigint, or null. Zone ids are rejected. */
export function parseIPv6(text: string): bigint | null {
  if (!text.includes(":") || text.includes("%")) return null;
  let head = text;
  let tailV4: number | null = null;
  const lastColon = text.lastIndexOf(":");
  if (text.slice(lastColon + 1).includes(".")) {
    tailV4 = parseIPv4(text.slice(lastColon + 1));
    if (tailV4 === null) return null;
    head = `${text.slice(0, lastColon + 1)}0:0`;
  }
  const halves = head.split("::");
  if (halves.length > 2) return null;
  const parseGroups = (part: string) => (part === "" ? [] : part.split(":"));
  const left = parseGroups(halves[0]);
  const right = halves.length === 2 ? parseGroups(halves[1]) : [];
  const groups = halves.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  if (groups.length !== 8 || (halves.length === 2 && left.length + right.length > 7)) return null;
  let value = BigInt(0);
  for (const group of groups) {
    if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
    value = (value << BigInt(16)) | BigInt(parseInt(group, 16));
  }
  if (tailV4 !== null) value = (value & ~BigInt(0xffffffff)) | BigInt(tailV4);
  return value;
}

export type ParsedAddress = { family: 4; value: number } | { family: 6; value: bigint };

/** Parses a client address. IPv4-mapped IPv6 (`::ffff:1.2.3.4`) becomes IPv4. Brackets and ports are stripped. */
export function parseAddress(raw: string): ParsedAddress | null {
  let text = raw.trim();
  if (text.startsWith("[")) {
    const end = text.indexOf("]");
    if (end < 0) return null;
    text = text.slice(1, end);
  } else if (/^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(text)) {
    text = text.slice(0, text.lastIndexOf(":"));
  }
  const v4 = parseIPv4(text);
  if (v4 !== null) return { family: 4, value: v4 };
  const v6 = parseIPv6(text);
  if (v6 === null) return null;
  if (v6 >> BigInt(32) === BigInt(0xffff)) return { family: 4, value: Number(v6 & BigInt(0xffffffff)) };
  return { family: 6, value: v6 };
}

function parseRangeBound(field: string): ParsedAddress | null {
  if (/^\d+$/.test(field)) {
    const n = BigInt(field);
    if (n <= MAX_IPV4) return { family: 4, value: Number(n) };
    if (n >> BigInt(128) !== BigInt(0)) return null;
    return { family: 6, value: n };
  }
  const parsed = parseIPv4(field);
  if (parsed !== null) return { family: 4, value: parsed };
  const v6 = parseIPv6(field);
  return v6 === null ? null : { family: 6, value: v6 };
}

function splitCsvLine(line: string): string[] {
  return line.split(",").map((field) => field.trim().replace(/^"(.*)"$/, "$1"));
}

export type CountryDatabase = {
  readonly ipv4Ranges: number;
  readonly ipv6Ranges: number;
  /** ISO 3166-1 alpha-2 for the address, or null when it isn't listed. */
  lookup(address: ParsedAddress): string | null;
};

const MASK64 = (BigInt(1) << BigInt(64)) - BigInt(1);

/** Builds an in-memory, binary-searchable database from CSV text. Throws if no usable range is found. */
export function buildCountryDatabase(csv: string): CountryDatabase {
  const countries: string[] = [];
  const countryIndex = new Map<string, number>();
  const indexOf = (code: string) => {
    let index = countryIndex.get(code);
    if (index === undefined) {
      index = countries.length;
      countries.push(code);
      countryIndex.set(code, index);
    }
    return index;
  };

  const v4: { start: number; end: number; country: number }[] = [];
  const v6: { start: bigint; end: bigint; country: number }[] = [];
  for (const line of csv.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const [startField, endField, codeField] = splitCsvLine(line);
    const code = codeField?.toUpperCase() ?? "";
    if (!/^[A-Z]{2}$/.test(code) || code === "ZZ") continue;
    const start = parseRangeBound(startField ?? "");
    const end = parseRangeBound(endField ?? "");
    if (!start || !end || start.family !== end.family) continue;
    if (start.family === 4 && end.family === 4 && start.value <= end.value) v4.push({ start: start.value, end: end.value, country: indexOf(code) });
    else if (start.family === 6 && end.family === 6 && start.value <= end.value) v6.push({ start: start.value, end: end.value, country: indexOf(code) });
  }
  if (v4.length + v6.length === 0) throw new Error("No usable IP ranges found in the country database.");

  v4.sort((a, b) => a.start - b.start);
  v6.sort((a, b) => (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));
  const v4Start = Uint32Array.from(v4, (r) => r.start);
  const v4End = Uint32Array.from(v4, (r) => r.end);
  const v4Country = Uint16Array.from(v4, (r) => r.country);
  // IPv6 bounds split into 64-bit halves in typed arrays (compact, no per-range objects).
  const v6StartHi = BigUint64Array.from(v6, (r) => r.start >> BigInt(64));
  const v6StartLo = BigUint64Array.from(v6, (r) => r.start & MASK64);
  const v6EndHi = BigUint64Array.from(v6, (r) => r.end >> BigInt(64));
  const v6EndLo = BigUint64Array.from(v6, (r) => r.end & MASK64);
  const v6Country = Uint16Array.from(v6, (r) => r.country);

  function lookupV4(value: number): string | null {
    let low = 0;
    let high = v4Start.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (v4Start[mid] <= value) {
        found = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    return found >= 0 && value <= v4End[found] ? countries[v4Country[found]] : null;
  }

  function lookupV6(value: bigint): string | null {
    const hi = value >> BigInt(64);
    const lo = value & MASK64;
    const lessOrEqual = (aHi: bigint, aLo: bigint, bHi: bigint, bLo: bigint) => aHi < bHi || (aHi === bHi && aLo <= bLo);
    let low = 0;
    let high = v6StartHi.length - 1;
    let found = -1;
    while (low <= high) {
      const mid = (low + high) >> 1;
      if (lessOrEqual(v6StartHi[mid], v6StartLo[mid], hi, lo)) {
        found = mid;
        low = mid + 1;
      } else high = mid - 1;
    }
    return found >= 0 && lessOrEqual(hi, lo, v6EndHi[found], v6EndLo[found]) ? countries[v6Country[found]] : null;
  }

  return {
    ipv4Ranges: v4.length,
    ipv6Ranges: v6.length,
    lookup(address) {
      if (address.family === 6) return lookupV6(address.value);
      // IP2Location's IPv6 file lists IPv4 as IPv4-mapped ranges only.
      return lookupV4(address.value) ?? (v6.length > 0 ? lookupV6((BigInt(0xffff) << BigInt(32)) | BigInt(address.value)) : null);
    },
  };
}

export type CountryLookupConfig =
  | { enabled: false }
  | { enabled: true; databasePath: string | null; clientIpHeader: string; trustedProxyHops: number };

/**
 * Country lookup settings (server environment). Off unless
 * `IGNIWATCH_ANALYTICS_COUNTRY=on`.
 * - `IGNIWATCH_ANALYTICS_COUNTRY_DB`: path to the CSV. If missing or
 *   unreadable, every event counts as Unknown.
 * - `IGNIWATCH_ANALYTICS_CLIENT_IP_HEADER`: the header the reverse proxy
 *   sets with the client address (default `x-forwarded-for`).
 * - `IGNIWATCH_ANALYTICS_TRUSTED_PROXY_HOPS`: how many proxies append to
 *   that header (default 1). The client address is that many entries from
 *   the right, since entries further left are client-supplied and can't be
 *   trusted.
 */
export function resolveCountryLookupConfig(env: Record<string, string | undefined>): CountryLookupConfig {
  if (env.IGNIWATCH_ANALYTICS_COUNTRY?.trim().toLowerCase() !== "on") return { enabled: false };
  const header = env.IGNIWATCH_ANALYTICS_CLIENT_IP_HEADER?.trim().toLowerCase() || "x-forwarded-for";
  const hops = Number(env.IGNIWATCH_ANALYTICS_TRUSTED_PROXY_HOPS ?? "1");
  return {
    enabled: true,
    databasePath: env.IGNIWATCH_ANALYTICS_COUNTRY_DB?.trim() || null,
    clientIpHeader: /^[a-z0-9-]+$/.test(header) ? header : "x-forwarded-for",
    trustedProxyHops: Number.isSafeInteger(hops) && hops >= 1 && hops <= 10 ? hops : 1,
  };
}

/** The trusted client address from the configured header: the entry `hops` from the right. */
export function resolveTrustedClientAddress(headerValue: string | null, trustedProxyHops: number): ParsedAddress | null {
  if (!headerValue) return null;
  const entries = headerValue
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  const entry = entries[entries.length - trustedProxyHops];
  return entry ? parseAddress(entry) : null;
}
