# Owner analytics

A private dashboard for the site owner. For each of the seven tools it shows **page visits** and that tool's **main action**, counted separately, each for today, the last 7 days and the last 30 days. It also has an optional **country breakdown** and a 30-day daily table.

Status: implemented locally, awaiting human review. Live usage and unique-visitor estimates are deliberately not included. Country lookup is built but **off by default** until the VPS proxy setup has been reviewed.

## Opening the dashboard

1. Generate credentials once (Node's built-in crypto, no dependency):

   ```sh
   npm run owner:hash-password
   ```

   Type a password of at least 12 characters (it is not echoed). The script prints two lines:

   ```
   IGNIWATCH_OWNER_PASSWORD_HASH=scrypt:16384:8:1:<salt>:<key>
   IGNIWATCH_OWNER_SESSION_SECRET=<random>
   ```

   Piping the password in also works, including from Windows PowerShell (a leading byte-order mark is stripped).

2. Set both as server environment variables, for example in the process manager's environment or an untracked `.env.local`. Never commit them. The password itself is not stored anywhere.
3. Optional storage settings:

   | Variable | Default | Notes |
   |---|---|---|
   | `IGNIWATCH_ANALYTICS_DIR` | `.data/analytics` (under the working directory) | Point this **outside the release directory** in production, e.g. `/var/lib/igniwatch/analytics`, so counts survive deploys and release switches. It is created on first write. |
   | `IGNIWATCH_ANALYTICS_TIME_ZONE` | `UTC` | Any IANA zone, e.g. `Asia/Karachi`. An invalid value falls back to UTC. |

4. Start the server (`npm run build && npm run start`) and open **`/owner/analytics`**. Signed-out visitors are sent to `/owner/login`. After signing in, the session lasts 12 hours or until **Sign out**.

If either credential variable is missing or malformed, the sign-in page says owner access isn't set up, and nothing is reachable.

## What is counted

**Page visit:** one per load of a tool page (a full load or a client-side navigation to it), sent once per mount by `PageVisitBeacon`.

**Action:** exactly one kind per tool. The rules live next to the code they watch, and the timer and Ambient rules are unit-tested against their engines.

| Tool | Dashboard label | Counts | Never counts |
|---|---|---|---|
| Stopwatch | Runs started | **Start** from idle (button or Space) | resume, pause, lap, reset |
| Countdown Timer | Countdowns started | **Start**, and **Restart** (a fresh run at full duration) | resume, pause, reset |
| Pomodoro Timer | Sessions started | **Start** of a session, and **Restart** (a fresh session) | resume, skip, the next phase (by hand or auto-start), ending a session |
| World Clock | Cities added | each city actually added | duplicates or a full list (both refused), removing, reordering. Page visits already cover people who only check the time. |
| Time Zone Converter | Conversions completed | once per settled result after a user change (see below) | the default conversion on page load, intermediate edits, re-renders, reordering or removing targets, the 12/24-hour toggle |
| Alarms | Alarms saved | a **new** alarm saved | editing an alarm, reminders |
| Ambient Sounds | Sounds started | **Play** from stopped | resuming after a pause, switching sounds, volume, the automatic resume after an alarm |

**Time Zone Converter "completed":** `lib/analytics/conversion-tracker.ts`. After any user change (source, date, time, Today/Tomorrow/Now, an ambiguity choice, a correction, adding a target), the result must resolve (a valid instant, at least one target) and then stay unchanged for 2 seconds. Typing "1", "10", "10:3", "10:35" quickly is therefore one conversion. The same result is never counted twice in a row.

The three timers' start rules are unchanged from the first release. Their old event kind (`start`) is still accepted as an action, so pages cached before this update keep counting.

Requests whose user agent looks like a crawler, a headless browser or a script are accepted and ignored (best effort).

## Countries (optional, off by default)

When enabled, the server resolves each event's country **locally**: it reads the trusted client address from the proxy-set header, looks it up in a local CSV database in memory, and adds 1 to that day's `(tool, visit|action, country)` counter. The address is never stored or logged. There is no external lookup service, no network request per event, and no new dependency.

The dashboard's **Countries** section shows each tool's visits and actions by country for today, 7 days and 30 days. Two special rows:

- **Unknown:** lookup was on, but there was no address, the address isn't in the database (private, loopback, unlisted), or the database couldn't be loaded.
- **Not recorded:** counted while lookup was off, or before countries existed (all first-release totals). These are **never assigned to a country** afterwards. The row is simply the tool's total minus the attributed counts.

### Setup

1. Download a country-level IP database in CSV form and place it outside the release directory, e.g. `/var/lib/igniwatch/geo/country.csv`. Both of these load unchanged:
   - DB-IP **IP to Country Lite** (`dbip-country-lite-YYYY-MM.csv`, CC BY 4.0, which requires attribution to DB-IP), IPv4 and IPv6.
   - IP2Location **LITE DB1** (`IP2LOCATION-LITE-DB1.CSV`, or the `.IPV6.CSV` variant), which has its own attribution terms.

   Refresh it monthly. The server reads it once at startup, on the first event, so restart after replacing it.
2. Set:

   | Variable | Default | Meaning |
   |---|---|---|
   | `IGNIWATCH_ANALYTICS_COUNTRY` | off | `on` enables lookup. Any other value, or unset, leaves it off. |
   | `IGNIWATCH_ANALYTICS_COUNTRY_DB` | none | Path to the CSV. Missing or unreadable means every event counts as Unknown and the dashboard says so. |
   | `IGNIWATCH_ANALYTICS_CLIENT_IP_HEADER` | `x-forwarded-for` | The header your reverse proxy sets with the client address. |
   | `IGNIWATCH_ANALYTICS_TRUSTED_PROXY_HOPS` | `1` | How many proxies append to that header. The client address is taken that many entries from the right. |

3. **Review the proxy before enabling (required).** The header must be set by the proxy, not trusted from the client.
   - With **nginx**, `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` appends the real address, so the default (rightmost entry, 1 hop) is correct. Entries a client adds further left are ignored.
   - `proxy_set_header X-Real-IP $remote_addr;` together with `IGNIWATCH_ANALYTICS_CLIENT_IP_HEADER=x-real-ip` also works.
   - Add one hop per extra proxy in front, e.g. a CDN in front of nginx.
   - The Node port must not be reachable directly from the internet, or a client could supply its own header.

## Privacy

Stored: one JSON file, `counts.json`:

```
{ version: 2, days: { "YYYY-MM-DD": { <tool>: { visits, actions, countries?: { <CC|unknown>: { visits, actions } } } } } }
```

Days older than 400 are dropped. The file grows with the number of distinct countries per day and tool, and stays small for a site of this size.

Never stored: IP addresses, user agents, visitor or session identifiers, cookies, referrers, cities or coordinates, and no event log of any kind. An event body is exactly `{ tool, kind }`; anything else (including a client-supplied country) is rejected. The browser sends events without cookies. The client address is used only in memory, for the rate limit and the country lookup.

## Endpoints

| Route | Access | Purpose |
|---|---|---|
| `POST /api/analytics/event` | Public, same-origin, rate-limited | `{ tool, kind }` adds 1 to a counter. Returns 204 and never reveals counts. |
| `POST /api/owner/login` | Same-origin form, rate-limited | Verifies the password and sets the session cookie. |
| `POST /api/owner/logout` | Same-origin | Clears the cookie. |
| `GET /api/owner/analytics` | Owner session only (401 otherwise) | The summary as JSON, including `countryLookup: "off" \| "on" \| "unavailable"`, `no-store`. |
| `/owner/analytics`, `/owner/login` | Dashboard: owner only (redirect otherwise) | Server-rendered, noindex, never cached by the Service Worker. |

## Storage and upgrades

The store (`src/lib/analytics/analytics-store.ts`) uses the same single-process model as the live-share store. Counts are loaded once and kept in memory. Every write is atomic (temp file + rename), and bursts are coalesced into one write. An event is acknowledged only after a write that includes it has reached disk, so acknowledged counts survive a restart. A corrupt file is moved aside (`counts.corrupt-<time>.json`) rather than overwritten.

A **version 1** file from the first release is read with every total unchanged: `starts` becomes `actions`, and no countries are added. It is rewritten as version 2 on the next event. It suits one `next start` process on a VPS. Serverless or multi-instance hosting would need a shared store behind the same `AnalyticsStore` interface.
