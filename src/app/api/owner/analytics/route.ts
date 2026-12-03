import { loadOwnerAnalytics } from "@/lib/analytics/owner-analytics-data";
import { errorResponse, jsonResponse } from "@/lib/live-share/live-share-http";

/**
 * GET /api/owner/analytics: the dashboard's data as JSON, for the signed-in
 * owner only. 401 for everyone else, with no counts in the body. Responses
 * are `no-store`.
 */
export async function GET() {
  const data = await loadOwnerAnalytics();
  if (!data) return errorResponse(401, "Owner sign-in required.");
  return jsonResponse({ ...data.summary, countryLookup: data.countryLookup });
}
