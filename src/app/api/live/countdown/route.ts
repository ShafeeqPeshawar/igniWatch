import {
  createLiveCountdownRecord,
  parseLiveCountdownUpdate,
  toLiveCountdownSnapshot,
} from "@/lib/live-share/live-countdown";
import { errorResponse, jsonResponse, readJsonBody } from "@/lib/live-share/live-share-http";
import { getLiveShareStore, maybeSweepExpiredLiveShares } from "@/lib/live-share/live-share-store";
import { generateLiveShareId, generateOwnerToken, hashOwnerToken } from "@/lib/live-share/live-share-tokens";

/**
 * POST /api/live/countdown — creates a live share for the caller's
 * current countdown. Returns the public id (for the link) and a separate
 * owner token, which is the only credential that can ever change it.
 */
export async function POST(request: Request) {
  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(body.status, body.error);

  const parsed = parseLiveCountdownUpdate(body.value, { requireRevision: false });
  if (!parsed.ok) return errorResponse(400, parsed.error);

  const now = Date.now();
  const ownerToken = generateOwnerToken();
  const record = createLiveCountdownRecord({
    id: generateLiveShareId(),
    ownerTokenHash: hashOwnerToken(ownerToken),
    update: parsed.value,
    serverNow: now,
  });

  const store = getLiveShareStore();
  await store.create(record);
  maybeSweepExpiredLiveShares(now);

  return jsonResponse(
    { id: record.id, ownerToken, revision: record.revision, snapshot: toLiveCountdownSnapshot(record, now) },
    201,
  );
}
