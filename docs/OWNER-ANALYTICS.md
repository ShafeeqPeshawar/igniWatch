# Owner analytics

A private dashboard for the site owner showing **page visits** and **timer starts** for Stopwatch, Countdown and Pomodoro. Each count is shown for today, the last 7 days and the last 30 days, with a 30-day daily table.

Status: first version, implemented locally, awaiting human review. Live usage, unique-visitor estimates and location are deliberately not included yet.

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

2. Set both as server environment variables, for example in the process manager's environment or an untracked `.env.local`. Never commit them. The password itself is not stored anywhere.
3. Optionally set where counts are stored and which time zone defines a "day":

   | Variable | Default | Notes |
   |---|---|---|
   | `IGNIWATCH_ANALYTICS_DIR` | `.data/analytics` (under the working directory) | Point this **outside the release directory** in production, e.g. `/var/lib/igniwatch/analytics`, so counts survive deploys and release switches. It is created on first write. |
   | `IGNIWATCH_ANALYTICS_TIME_ZONE` | `UTC` | Any IANA zone, e.g. `Asia/Karachi`. An invalid value falls back to UTC. |

4. Start the server (`npm run build && npm run start`) and open **`/owner/analytics`**, e.g. `http://localhost:3000/owner/analytics`. Signed-out visitors are sent to `/owner/login`. After signing in, the session lasts 12 hours or until **Sign out**. `/owner` redirects to the dashboard.

If either credential variable is missing or malformed, the sign-in page says owner access isn't set up, and nothing is reachable.

## What is counted

- **Page visit:** one per load of `/stopwatch`, `/countdown-timer` or `/pomodoro-timer` (a full load or a client-side navigation to it). `PageVisitBeacon` sends it once per mount.
- **Timer start:** a new run or a new Pomodoro session only (`src/lib/analytics/timer-start.ts`, tested against the timing engines):
  - Stopwatch: **Start** from idle (button or Space). Not resume, pause, lap or reset.
  - Countdown: **Start**, and **Restart** (a fresh run at full duration, from paused or finished). Not resume.
  - Pomodoro: **Start** of a session, and **Restart** (a fresh session). Not resume, skip, the next phase (by hand or by auto-start), or ending a session.
- Requests whose user agent looks like a crawler, a headless browser or a script are accepted and ignored (best effort).

## Privacy

Stored: one JSON file, `counts.json`, with `{ version, days: { "YYYY-MM-DD": { stopwatch|countdown|pomodoro: { visits, starts } } } }`. Days older than 400 are dropped.

Never stored: IP addresses, user agents, visitor or session identifiers, cookies, referrers, or location. An event body is exactly `{ tool, kind }`, and anything else is rejected. The browser sends events without cookies. The client address is used only as an in-memory rate-limit key.

## Endpoints

| Route | Access | Purpose |
|---|---|---|
| `POST /api/analytics/event` | Public, same-origin, rate-limited | `{ tool, kind }` adds 1 to a counter. Returns 204 and never reveals counts. |
| `POST /api/owner/login` | Same-origin form, rate-limited | Verifies the password and sets the session cookie. |
| `POST /api/owner/logout` | Same-origin | Clears the cookie. |
| `GET /api/owner/analytics` | Owner session only (401 otherwise) | The dashboard summary as JSON, `no-store`. |
| `/owner/analytics`, `/owner/login` | Dashboard: owner only (redirect otherwise) | Server-rendered, noindex, never cached by the Service Worker. |

## Storage and hosting

The store (`src/lib/analytics/analytics-store.ts`) uses the same single-process model as the live-share store. Counts are loaded once and kept in memory. Every write is atomic (temp file + rename), and bursts are coalesced into one write. An event is acknowledged only after a write that includes it has reached disk, so acknowledged counts survive a restart. A corrupt file is moved aside (`counts.corrupt-<time>.json`) rather than overwritten. It suits one `next start` process on a VPS. Serverless or multi-instance hosting would need a shared store behind the same `AnalyticsStore` interface.

Sessions are stateless signed cookies, so a server restart or release change does not sign the owner out. Changing the password or the secret signs everyone out.
