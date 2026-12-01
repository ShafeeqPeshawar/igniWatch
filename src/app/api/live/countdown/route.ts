import {
  canCreateLiveShare,
  createLiveCountdownRecord,
  parseLiveCountdownUpdate,
  parseLiveTimerType,
  toLiveCountdownSnapshot,
} from "@/lib/live-share/live-countdown";
import {
  canCreateLiveStopwatchShare,
  createLiveStopwatchRecord,
  parseLiveStopwatchUpdate,
  toLiveStopwatchSnapshot,
} from "@/lib/live-share/live-stopwatch";
import { errorResponse, jsonResponse, readJsonBody } from "@/lib/live-share/live-share-http";
import { getLiveShareStore, maybeSweepExpiredLiveShares } from "@/lib/live-share/live-share-store";
import { generateLiveShareId, generateOwnerToken, hashOwnerToken } from "@/lib/live-share/live-share-tokens";
import { getLiveShareCreateRateLimiter, resolveClientKey } from "@/lib/live-share/rate-limit";

/**
 * POST /api/live/countdown — creates a live share (Countdown Timer,
 * Pomodoro long break, or — with `timerType: "stopwatch"` — Stopwatch).
 * Returns the public id (for the link) and a separate owner token, which
 * is the only credential that can ever change it. (The path predates the
 * other timer types; it's internal and kept so existing links and
 * clients keep working.)
 */
export async function POST(request: Request) {
  // Checked before anything else (including body parsing), so a flood of
  // requests costs as little as possible. See rate-limit.ts for the
  // per-client + global design. Shared by every timer type.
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

  const now = Date.now();
  const ownerToken = generateOwnerToken();
  const ownerTokenHash = hashOwnerToken(ownerToken);
  const id = generateLiveShareId();
  const isStopwatch =
    typeof body.value === "object" && body.value !== null && (body.value as { timerType?: unknown }).timerType === "stopwatch";

  let response: { record: { id: string; revision: number }; snapshot: unknown };
  if (isStopwatch) {
    const parsed = parseLiveStopwatchUpdate(body.value, { requireRevision: false });
    if (!parsed.ok) return errorResponse(400, parsed.error);
    if (!canCreateLiveStopwatchShare(parsed.value)) {
      return errorResponse(400, "A stopwatch can only be shared while it is running or paused.");
    }
    const record = createLiveStopwatchRecord({ id, ownerTokenHash, update: parsed.value, serverNow: now });
    await getLiveShareStore().create(record);
    response = { record, snapshot: toLiveStopwatchSnapshot(record, now) };
  } else {
    const parsed = parseLiveCountdownUpdate(body.value, { requireRevision: false });
    if (!parsed.ok) return errorResponse(400, parsed.error);
    const timerType = parseLiveTimerType(body.value);
    if (!timerType.ok) return errorResponse(400, timerType.error);
    if (!canCreateLiveShare(timerType.value, parsed.value)) {
      return errorResponse(400, "A long break can only be shared while it is running or paused.");
    }
    const record = createLiveCountdownRecord({ id, ownerTokenHash, update: parsed.value, serverNow: now, timerType: timerType.value });
    await getLiveShareStore().create(record);
    response = { record, snapshot: toLiveCountdownSnapshot(record, now) };
  }

  maybeSweepExpiredLiveShares(now);
  return jsonResponse(
    { id: response.record.id, ownerToken, revision: response.record.revision, snapshot: response.snapshot },
    201,
  );
}
