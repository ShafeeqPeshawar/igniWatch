/**
 * A curated, bundled directory of internationally useful cities and their
 * IANA time zones — not an attempt to cover every populated zone, and not
 * sourced from an external API or geocoding service (see docs/SECURITY.md
 * and docs/ARCHITECTURE.md: World Clock must work fully offline, with no
 * network request and no third party seeing what a user searches for).
 *
 * Every `timeZone` below is a real IANA identifier — never invented — and
 * is validated at test time by actually constructing an
 * `Intl.DateTimeFormat` with it (see city-directory.test.ts and
 * `isValidTimeZone` below). That validation deliberately does not rely on
 * `Intl.supportedValuesOf("timeZone")` membership alone: that API reports
 * only each zone's *current ICU-canonical* spelling, and different
 * ICU/runtime versions disagree about which of two equally-real spellings
 * (e.g. "Asia/Kolkata" vs the older "Asia/Calcutta", or "Europe/Kyiv" vs
 * "Europe/Kiev") is canonical today — both resolve correctly either way.
 * Constructing `Intl.DateTimeFormat` is what actually proves an identifier
 * works, on any runtime.
 */

export type CityEntry = {
  readonly id: string;
  readonly city: string;
  readonly country: string;
  readonly timeZone: string;
  readonly aliases?: readonly string[];
};

type RawCityEntry = {
  city: string;
  country: string;
  timeZone: string;
  aliases?: readonly string[];
};

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-+|-+$)/g, "");
}

/** Stable directory identity for a city+country pair — see saved-location.ts, which uses this (not the display name alone) to detect duplicates, since city names are not unique. */
export function cityEntryId(city: string, country: string): string {
  return `${slugify(city)}-${slugify(country)}`;
}

function toCityEntry(raw: RawCityEntry): CityEntry {
  return { ...raw, id: cityEntryId(raw.city, raw.country) };
}

// prettier-ignore
const RAW_CITY_DIRECTORY: readonly RawCityEntry[] = [
  // --- United States ---
  { city: "New York", country: "United States", timeZone: "America/New_York", aliases: ["NYC", "New York City"] },
  { city: "Los Angeles", country: "United States", timeZone: "America/Los_Angeles", aliases: ["LA"] },
  { city: "Chicago", country: "United States", timeZone: "America/Chicago" },
  { city: "Houston", country: "United States", timeZone: "America/Chicago" },
  { city: "Phoenix", country: "United States", timeZone: "America/Phoenix" },
  { city: "Philadelphia", country: "United States", timeZone: "America/New_York" },
  { city: "San Antonio", country: "United States", timeZone: "America/Chicago" },
  { city: "San Diego", country: "United States", timeZone: "America/Los_Angeles" },
  { city: "Dallas", country: "United States", timeZone: "America/Chicago" },
  { city: "Austin", country: "United States", timeZone: "America/Chicago" },
  { city: "San Francisco", country: "United States", timeZone: "America/Los_Angeles", aliases: ["SF"] },
  { city: "Seattle", country: "United States", timeZone: "America/Los_Angeles" },
  { city: "Denver", country: "United States", timeZone: "America/Denver" },
  { city: "Boston", country: "United States", timeZone: "America/New_York" },
  { city: "Washington, D.C.", country: "United States", timeZone: "America/New_York", aliases: ["Washington", "DC"] },
  { city: "Miami", country: "United States", timeZone: "America/New_York" },
  { city: "Atlanta", country: "United States", timeZone: "America/New_York" },
  { city: "Las Vegas", country: "United States", timeZone: "America/Los_Angeles" },
  { city: "Portland", country: "United States", timeZone: "America/Los_Angeles" },
  { city: "Detroit", country: "United States", timeZone: "America/Detroit" },
  { city: "Minneapolis", country: "United States", timeZone: "America/Chicago" },
  { city: "Charlotte", country: "United States", timeZone: "America/New_York" },
  { city: "Orlando", country: "United States", timeZone: "America/New_York" },
  { city: "Salt Lake City", country: "United States", timeZone: "America/Denver" },
  { city: "Indianapolis", country: "United States", timeZone: "America/Indiana/Indianapolis" },
  { city: "St. Louis", country: "United States", timeZone: "America/Chicago" },
  { city: "Honolulu", country: "United States", timeZone: "Pacific/Honolulu" },
  { city: "Anchorage", country: "United States", timeZone: "America/Anchorage" },

  // --- Canada ---
  { city: "Toronto", country: "Canada", timeZone: "America/Toronto" },
  { city: "Vancouver", country: "Canada", timeZone: "America/Vancouver" },
  { city: "Montreal", country: "Canada", timeZone: "America/Toronto" },
  { city: "Calgary", country: "Canada", timeZone: "America/Edmonton" },
  { city: "Ottawa", country: "Canada", timeZone: "America/Toronto" },
  { city: "Winnipeg", country: "Canada", timeZone: "America/Winnipeg" },
  { city: "Halifax", country: "Canada", timeZone: "America/Halifax" },

  // --- Mexico & Caribbean ---
  { city: "Mexico City", country: "Mexico", timeZone: "America/Mexico_City" },
  { city: "Cancun", country: "Mexico", timeZone: "America/Cancun" },
  { city: "Guadalajara", country: "Mexico", timeZone: "America/Mexico_City" },
  { city: "Havana", country: "Cuba", timeZone: "America/Havana" },
  { city: "Kingston", country: "Jamaica", timeZone: "America/Jamaica" },
  { city: "Nassau", country: "Bahamas", timeZone: "America/Nassau" },
  { city: "San Juan", country: "Puerto Rico", timeZone: "America/Puerto_Rico" },

  // --- South America ---
  { city: "São Paulo", country: "Brazil", timeZone: "America/Sao_Paulo" },
  { city: "Rio de Janeiro", country: "Brazil", timeZone: "America/Sao_Paulo" },
  { city: "Brasília", country: "Brazil", timeZone: "America/Sao_Paulo" },
  { city: "Buenos Aires", country: "Argentina", timeZone: "America/Argentina/Buenos_Aires" },
  { city: "Santiago", country: "Chile", timeZone: "America/Santiago" },
  { city: "Lima", country: "Peru", timeZone: "America/Lima" },
  { city: "Bogotá", country: "Colombia", timeZone: "America/Bogota" },
  { city: "Caracas", country: "Venezuela", timeZone: "America/Caracas" },
  { city: "Quito", country: "Ecuador", timeZone: "America/Guayaquil" },
  { city: "Montevideo", country: "Uruguay", timeZone: "America/Montevideo" },
  { city: "La Paz", country: "Bolivia", timeZone: "America/La_Paz" },
  { city: "Panama City", country: "Panama", timeZone: "America/Panama" },
  { city: "San José", country: "Costa Rica", timeZone: "America/Costa_Rica" },

  // --- United Kingdom & Ireland ---
  { city: "London", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "Manchester", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "Birmingham", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "Edinburgh", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "Glasgow", country: "United Kingdom", timeZone: "Europe/London" },
  { city: "Dublin", country: "Ireland", timeZone: "Europe/Dublin" },

  // --- Western & Central Europe ---
  { city: "Paris", country: "France", timeZone: "Europe/Paris" },
  { city: "Lyon", country: "France", timeZone: "Europe/Paris" },
  { city: "Nice", country: "France", timeZone: "Europe/Paris" },
  { city: "Berlin", country: "Germany", timeZone: "Europe/Berlin" },
  { city: "Munich", country: "Germany", timeZone: "Europe/Berlin" },
  { city: "Frankfurt", country: "Germany", timeZone: "Europe/Berlin" },
  { city: "Hamburg", country: "Germany", timeZone: "Europe/Berlin" },
  { city: "Amsterdam", country: "Netherlands", timeZone: "Europe/Amsterdam" },
  { city: "Rotterdam", country: "Netherlands", timeZone: "Europe/Amsterdam" },
  { city: "Brussels", country: "Belgium", timeZone: "Europe/Brussels" },
  { city: "Madrid", country: "Spain", timeZone: "Europe/Madrid" },
  { city: "Barcelona", country: "Spain", timeZone: "Europe/Madrid" },
  { city: "Lisbon", country: "Portugal", timeZone: "Europe/Lisbon" },
  { city: "Porto", country: "Portugal", timeZone: "Europe/Lisbon" },
  { city: "Rome", country: "Italy", timeZone: "Europe/Rome" },
  { city: "Milan", country: "Italy", timeZone: "Europe/Rome" },
  { city: "Venice", country: "Italy", timeZone: "Europe/Rome" },
  { city: "Naples", country: "Italy", timeZone: "Europe/Rome" },
  { city: "Zurich", country: "Switzerland", timeZone: "Europe/Zurich" },
  { city: "Geneva", country: "Switzerland", timeZone: "Europe/Zurich" },
  { city: "Vienna", country: "Austria", timeZone: "Europe/Vienna" },
  { city: "Luxembourg", country: "Luxembourg", timeZone: "Europe/Luxembourg" },
  { city: "Monaco", country: "Monaco", timeZone: "Europe/Monaco" },
  { city: "Valletta", country: "Malta", timeZone: "Europe/Malta" },

  // --- Nordics ---
  { city: "Copenhagen", country: "Denmark", timeZone: "Europe/Copenhagen" },
  { city: "Stockholm", country: "Sweden", timeZone: "Europe/Stockholm" },
  { city: "Oslo", country: "Norway", timeZone: "Europe/Oslo" },
  { city: "Helsinki", country: "Finland", timeZone: "Europe/Helsinki" },
  { city: "Reykjavik", country: "Iceland", timeZone: "Atlantic/Reykjavik" },

  // --- Central & Eastern Europe ---
  { city: "Prague", country: "Czech Republic", timeZone: "Europe/Prague" },
  { city: "Warsaw", country: "Poland", timeZone: "Europe/Warsaw" },
  { city: "Krakow", country: "Poland", timeZone: "Europe/Warsaw" },
  { city: "Gdansk", country: "Poland", timeZone: "Europe/Warsaw" },
  { city: "Budapest", country: "Hungary", timeZone: "Europe/Budapest" },
  { city: "Bratislava", country: "Slovakia", timeZone: "Europe/Bratislava" },
  { city: "Ljubljana", country: "Slovenia", timeZone: "Europe/Ljubljana" },
  { city: "Zagreb", country: "Croatia", timeZone: "Europe/Zagreb" },
  { city: "Belgrade", country: "Serbia", timeZone: "Europe/Belgrade" },
  { city: "Bucharest", country: "Romania", timeZone: "Europe/Bucharest" },
  { city: "Sofia", country: "Bulgaria", timeZone: "Europe/Sofia" },
  { city: "Athens", country: "Greece", timeZone: "Europe/Athens" },
  { city: "Vilnius", country: "Lithuania", timeZone: "Europe/Vilnius" },
  { city: "Riga", country: "Latvia", timeZone: "Europe/Riga" },
  { city: "Tallinn", country: "Estonia", timeZone: "Europe/Tallinn" },
  { city: "Istanbul", country: "Turkey", timeZone: "Europe/Istanbul" },
  { city: "Ankara", country: "Turkey", timeZone: "Europe/Istanbul" },
  { city: "Moscow", country: "Russia", timeZone: "Europe/Moscow" },
  { city: "Kyiv", country: "Ukraine", timeZone: "Europe/Kyiv" },

  // --- Middle East ---
  { city: "Dubai", country: "United Arab Emirates", timeZone: "Asia/Dubai" },
  { city: "Abu Dhabi", country: "United Arab Emirates", timeZone: "Asia/Dubai" },
  { city: "Riyadh", country: "Saudi Arabia", timeZone: "Asia/Riyadh" },
  { city: "Jeddah", country: "Saudi Arabia", timeZone: "Asia/Riyadh" },
  { city: "Doha", country: "Qatar", timeZone: "Asia/Qatar" },
  { city: "Kuwait City", country: "Kuwait", timeZone: "Asia/Kuwait" },
  { city: "Manama", country: "Bahrain", timeZone: "Asia/Bahrain" },
  { city: "Muscat", country: "Oman", timeZone: "Asia/Muscat" },
  { city: "Amman", country: "Jordan", timeZone: "Asia/Amman" },
  { city: "Beirut", country: "Lebanon", timeZone: "Asia/Beirut" },
  { city: "Tel Aviv", country: "Israel", timeZone: "Asia/Jerusalem" },
  { city: "Baghdad", country: "Iraq", timeZone: "Asia/Baghdad" },
  { city: "Tehran", country: "Iran", timeZone: "Asia/Tehran" },

  // --- Africa ---
  { city: "Cairo", country: "Egypt", timeZone: "Africa/Cairo" },
  { city: "Johannesburg", country: "South Africa", timeZone: "Africa/Johannesburg" },
  { city: "Cape Town", country: "South Africa", timeZone: "Africa/Johannesburg" },
  { city: "Lagos", country: "Nigeria", timeZone: "Africa/Lagos" },
  { city: "Abuja", country: "Nigeria", timeZone: "Africa/Lagos" },
  { city: "Nairobi", country: "Kenya", timeZone: "Africa/Nairobi" },
  { city: "Addis Ababa", country: "Ethiopia", timeZone: "Africa/Addis_Ababa" },
  { city: "Casablanca", country: "Morocco", timeZone: "Africa/Casablanca" },
  { city: "Algiers", country: "Algeria", timeZone: "Africa/Algiers" },
  { city: "Tunis", country: "Tunisia", timeZone: "Africa/Tunis" },
  { city: "Tripoli", country: "Libya", timeZone: "Africa/Tripoli" },
  { city: "Accra", country: "Ghana", timeZone: "Africa/Accra" },
  { city: "Dakar", country: "Senegal", timeZone: "Africa/Dakar" },
  { city: "Khartoum", country: "Sudan", timeZone: "Africa/Khartoum" },
  { city: "Kinshasa", country: "DR Congo", timeZone: "Africa/Kinshasa" },
  { city: "Dar es Salaam", country: "Tanzania", timeZone: "Africa/Dar_es_Salaam" },
  { city: "Kampala", country: "Uganda", timeZone: "Africa/Kampala" },
  { city: "Lusaka", country: "Zambia", timeZone: "Africa/Lusaka" },
  { city: "Harare", country: "Zimbabwe", timeZone: "Africa/Harare" },
  { city: "Maputo", country: "Mozambique", timeZone: "Africa/Maputo" },
  { city: "Luanda", country: "Angola", timeZone: "Africa/Luanda" },

  // --- South Asia ---
  { city: "Delhi", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Mumbai", country: "India", timeZone: "Asia/Kolkata", aliases: ["Bombay"] },
  { city: "Bengaluru", country: "India", timeZone: "Asia/Kolkata", aliases: ["Bangalore"] },
  { city: "Chennai", country: "India", timeZone: "Asia/Kolkata", aliases: ["Madras"] },
  { city: "Kolkata", country: "India", timeZone: "Asia/Kolkata", aliases: ["Calcutta"] },
  { city: "Hyderabad", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Pune", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Ahmedabad", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Jaipur", country: "India", timeZone: "Asia/Kolkata" },
  { city: "Karachi", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Lahore", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Islamabad", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Peshawar", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Faisalabad", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Quetta", country: "Pakistan", timeZone: "Asia/Karachi" },
  { city: "Dhaka", country: "Bangladesh", timeZone: "Asia/Dhaka" },
  { city: "Chittagong", country: "Bangladesh", timeZone: "Asia/Dhaka" },
  { city: "Colombo", country: "Sri Lanka", timeZone: "Asia/Colombo" },
  { city: "Kathmandu", country: "Nepal", timeZone: "Asia/Kathmandu" },
  { city: "Kabul", country: "Afghanistan", timeZone: "Asia/Kabul" },

  // --- East & Southeast Asia ---
  { city: "Tokyo", country: "Japan", timeZone: "Asia/Tokyo" },
  { city: "Osaka", country: "Japan", timeZone: "Asia/Tokyo" },
  { city: "Seoul", country: "South Korea", timeZone: "Asia/Seoul" },
  { city: "Busan", country: "South Korea", timeZone: "Asia/Seoul" },
  { city: "Beijing", country: "China", timeZone: "Asia/Shanghai", aliases: ["Peking"] },
  { city: "Shanghai", country: "China", timeZone: "Asia/Shanghai" },
  { city: "Shenzhen", country: "China", timeZone: "Asia/Shanghai" },
  { city: "Guangzhou", country: "China", timeZone: "Asia/Shanghai", aliases: ["Canton"] },
  { city: "Hong Kong", country: "Hong Kong", timeZone: "Asia/Hong_Kong", aliases: ["HK"] },
  { city: "Macau", country: "Macau", timeZone: "Asia/Macau" },
  { city: "Taipei", country: "Taiwan", timeZone: "Asia/Taipei" },
  { city: "Singapore", country: "Singapore", timeZone: "Asia/Singapore" },
  { city: "Kuala Lumpur", country: "Malaysia", timeZone: "Asia/Kuala_Lumpur" },
  { city: "Jakarta", country: "Indonesia", timeZone: "Asia/Jakarta" },
  { city: "Bali", country: "Indonesia", timeZone: "Asia/Makassar", aliases: ["Denpasar"] },
  { city: "Manila", country: "Philippines", timeZone: "Asia/Manila" },
  { city: "Bangkok", country: "Thailand", timeZone: "Asia/Bangkok" },
  { city: "Ho Chi Minh City", country: "Vietnam", timeZone: "Asia/Ho_Chi_Minh", aliases: ["Saigon"] },
  { city: "Hanoi", country: "Vietnam", timeZone: "Asia/Ho_Chi_Minh" },
  { city: "Phnom Penh", country: "Cambodia", timeZone: "Asia/Phnom_Penh" },
  { city: "Yangon", country: "Myanmar", timeZone: "Asia/Yangon" },
  { city: "Ulaanbaatar", country: "Mongolia", timeZone: "Asia/Ulaanbaatar" },
  { city: "Surabaya", country: "Indonesia", timeZone: "Asia/Jakarta" },

  // --- Oceania & Pacific ---
  { city: "Sydney", country: "Australia", timeZone: "Australia/Sydney" },
  { city: "Melbourne", country: "Australia", timeZone: "Australia/Melbourne" },
  { city: "Brisbane", country: "Australia", timeZone: "Australia/Brisbane" },
  { city: "Perth", country: "Australia", timeZone: "Australia/Perth" },
  { city: "Adelaide", country: "Australia", timeZone: "Australia/Adelaide" },
  { city: "Canberra", country: "Australia", timeZone: "Australia/Sydney" },
  { city: "Hobart", country: "Australia", timeZone: "Australia/Hobart" },
  { city: "Darwin", country: "Australia", timeZone: "Australia/Darwin" },
  { city: "Auckland", country: "New Zealand", timeZone: "Pacific/Auckland" },
  { city: "Wellington", country: "New Zealand", timeZone: "Pacific/Auckland" },
  { city: "Christchurch", country: "New Zealand", timeZone: "Pacific/Auckland" },
  { city: "Suva", country: "Fiji", timeZone: "Pacific/Fiji" },
  { city: "Port Moresby", country: "Papua New Guinea", timeZone: "Pacific/Port_Moresby" },
  { city: "Nouméa", country: "New Caledonia", timeZone: "Pacific/Noumea" },
  { city: "Apia", country: "Samoa", timeZone: "Pacific/Apia" },
  { city: "Papeete", country: "French Polynesia", timeZone: "Pacific/Tahiti" },
  { city: "Guam", country: "Guam", timeZone: "Pacific/Guam" },
];

export const CITY_DIRECTORY: readonly CityEntry[] = RAW_CITY_DIRECTORY.map(toCityEntry);

/** The directory's actual size, for display copy that should never hand-type a number that could drift from the real dataset (e.g. "Search 200+ cities"). */
export const CITY_DIRECTORY_SIZE = CITY_DIRECTORY.length;

export function findCityEntry(city: string, country: string): CityEntry | undefined {
  return CITY_DIRECTORY.find((entry) => entry.city === city && entry.country === country);
}

export function findCityEntryById(id: string): CityEntry | undefined {
  return CITY_DIRECTORY.find((entry) => entry.id === id);
}

/** Validates an IANA identifier by actually constructing `Intl.DateTimeFormat` with it — see the module comment for why this is preferred over `Intl.supportedValuesOf` membership. */
export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone });
    return true;
  } catch {
    return false;
  }
}

function normalize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

const DEFAULT_SEARCH_LIMIT = 8;

/**
 * Prefix matches on the city name rank highest, then prefix matches on an
 * alias, then substrings within the city name, then substrings within an
 * alias, then the country name — so searching "man" finds Manchester
 * before it finds, say, a country whose name happens to contain "man".
 * Ties are broken alphabetically (city, then country) rather than left to
 * array order, so results are deterministic across calls/runtimes.
 */
function rankMatch(entry: CityEntry, normalizedQuery: string): number | null {
  const city = normalize(entry.city);
  const country = normalize(entry.country);
  const aliases = (entry.aliases ?? []).map(normalize);

  if (city.startsWith(normalizedQuery)) return 0;
  if (aliases.some((alias) => alias.startsWith(normalizedQuery))) return 1;
  if (city.includes(normalizedQuery)) return 2;
  if (aliases.some((alias) => alias.includes(normalizedQuery))) return 3;
  if (country.startsWith(normalizedQuery)) return 4;
  if (country.includes(normalizedQuery)) return 5;
  return null;
}

export function searchCities(query: string, limit: number = DEFAULT_SEARCH_LIMIT): CityEntry[] {
  const normalizedQuery = normalize(query);
  if (normalizedQuery.length === 0) return [];

  const scored = CITY_DIRECTORY.map((entry) => ({ entry, rank: rankMatch(entry, normalizedQuery) })).filter(
    (scored): scored is { entry: CityEntry; rank: number } => scored.rank !== null,
  );

  scored.sort((a, b) => {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const cityCompare = a.entry.city.localeCompare(b.entry.city);
    if (cityCompare !== 0) return cityCompare;
    return a.entry.country.localeCompare(b.entry.country);
  });

  return scored.slice(0, limit).map((s) => s.entry);
}
