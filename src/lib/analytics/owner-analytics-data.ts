/**
 * The one server-side way to read the owner analytics: checks the owner
 * session first and returns null (no data) for anyone else. Shared by the
 * /owner/analytics page and GET /api/owner/analytics, so both apply exactly
 * the same check.
 */
import { isOwnerSignedIn } from "@/lib/owner-auth/owner-access";
import { summarizeAnalytics, type AnalyticsSummary } from "./analytics-model";
import { getAnalyticsStore } from "./analytics-store";
import { getCountryLookupStatus, type CountryLookupStatus } from "./country-resolver";

export type OwnerAnalyticsResult = { summary: AnalyticsSummary; countryLookup: CountryLookupStatus; generatedAt: number } | null;

export async function loadOwnerAnalytics(): Promise<OwnerAnalyticsResult> {
  const now = Date.now();
  if (!(await isOwnerSignedIn(now))) return null;
  const store = getAnalyticsStore();
  return {
    summary: summarizeAnalytics(await store.read(), now, store.timeZone),
    countryLookup: await getCountryLookupStatus(),
    generatedAt: now,
  };
}
