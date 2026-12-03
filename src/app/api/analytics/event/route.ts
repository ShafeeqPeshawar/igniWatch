import { ANALYTICS_MAX_EVENT_BODY_BYTES, isLikelyBot, parseAnalyticsEvent } from "@/lib/analytics/analytics-model";
import { getAnalyticsStore } from "@/lib/analytics/analytics-store";
import { resolveRequestCountry } from "@/lib/analytics/country-resolver";
import { emptyResponse, errorResponse } from "@/lib/live-share/live-share-http";
import { resolveClientKey } from "@/lib/live-share/rate-limit";
import { getAnalyticsEventRateLimiter } from "@/lib/owner-auth/rate-limits";
import { isSameOriginRequest, sameOriginHeadersOf } from "@/lib/owner-auth/request-origin";

/**
 * POST /api/analytics/event: `{ tool, kind }` → one aggregate counter + 1
 * (plus that day's country counter when country lookup is on). Public (the
 * tool pages call it) but write-only. It returns nothing about the counts,
 * which only the owner endpoints can read. Nothing about the request
 * (address, user agent, cookies) is stored.
 *
 * 204 when counted or deliberately ignored (a likely bot), 400 bad body,
 * 403 cross-site, 413 too large, 429 rate-limited.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(sameOriginHeadersOf(request))) return errorResponse(403, "Cross-site requests are not accepted.");

  const decision = getAnalyticsEventRateLimiter().consume(resolveClientKey(request.headers.get("x-forwarded-for")), Date.now());
  if (!decision.allowed) return errorResponse(429, "Too many events.");

  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > ANALYTICS_MAX_EVENT_BODY_BYTES) return errorResponse(413, "Body too large.");
  const text = await request.text();
  if (text.length > ANALYTICS_MAX_EVENT_BODY_BYTES) return errorResponse(413, "Body too large.");

  let event;
  try {
    event = parseAnalyticsEvent(JSON.parse(text));
  } catch {
    event = null;
  }
  if (!event) return errorResponse(400, "Unknown event.");

  if (isLikelyBot(request.headers.get("user-agent"))) return emptyResponse(204);

  // Country (only when lookup is enabled): resolved in memory from the
  // trusted client address, then only the country code is counted.
  const country = await resolveRequestCountry(request.headers);
  await getAnalyticsStore().record(event, Date.now(), country);
  return emptyResponse(204);
}
