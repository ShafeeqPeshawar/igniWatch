import {
  canCreateLiveShare,
  createLiveCountdownRecord,
  parseLiveCountdownUpdate,
  parseLiveTimerType,
  toLiveCountdownSnapshot,
} from "@/lib/live-share/live-countdown";
import { errorResponse, jsonResponse, readJsonBody } from "@/lib/live-share/live-share-http";
import { getLiveShareStore, maybeSweepExpiredLiveShares } from "@/lib/live-share/live-share-store";
import { generateLiveShareId, generateOwnerToken, hashOwnerToken } from "@/lib/live-share/live-share-tokens";
import { getLiveShareCreateRateLimiter, resolveClientKey } from "@/lib/live-share/rate-limit";

/**
 * POST /api/live/countdown — creates a live share for the caller's
 * current countdown. Returns the public id (for the link) and a separate
 * owner token, which is the only credential that can ever change it.
 */
export async function POST(request: Request) {
  // Checked before anything else (including body parsing), so a flood of
  // requests costs as little as possible. See rate-limit.ts for the
  // per-client + global design.
  const decision = getLiveShareCreateRateLimiter().consume(
    resolveClientKey(request.headers.get("x-forwarded-for")),
    Date.now(),
  );
  if (!decision.allowed) {
    const response = errorResponse(429, "Too many live timers created recently. Try again later.");
    response.headers.set("Retry-After", String(Math.ceil(decision.retryAfterMs / 1000)));
    return response;
  }

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(body.status, body.error);

  const parsed = parseLiveCountdownUpdate(body.value, { requireRevision: false });
  if (!parsed.ok) return errorResponse(400, parsed.error);
  const timerType = parseLiveTimerType(body.value);
  if (!timerType.ok) return errorResponse(400, timerType.error);
  if (!canCreateLiveShare(timerType.value, parsed.value)) {
    return errorResponse(400, "A long break can only be shared while it is running or paused.");
  }

  const now = Date.now();
  const ownerToken = generateOwnerToken();
  const record = createLiveCountdownRecord({
    id: generateLiveShareId(),
    ownerTokenHash: hashOwnerToken(ownerToken),
    update: parsed.value,
    serverNow: now,
    timerType: timerType.value,
  });

  const store = getLiveShareStore();
  await store.create(record);
  maybeSweepExpiredLiveShares(now);

  return jsonResponse(
    { id: record.id, ownerToken, revision: record.revision, snapshot: toLiveCountdownSnapshot(record, now) },
    201,
  );
}
