import { applyLiveCountdownUpdate, isValidLiveShareId, parseLiveCountdownUpdate } from "@/lib/live-share/live-countdown";
import { applyLiveStopwatchUpdate, parseLiveStopwatchUpdate } from "@/lib/live-share/live-stopwatch";
import { toLiveShareSnapshot, type LiveShareRecord } from "@/lib/live-share/live-share-record";
import { emptyResponse, errorResponse, jsonResponse, readJsonBody } from "@/lib/live-share/live-share-http";
import { getLiveShareStore } from "@/lib/live-share/live-share-store";
import { readBearerToken, verifyOwnerToken } from "@/lib/live-share/live-share-tokens";

type Context = { params: Promise<{ id: string }> };

/** GET — public, read-only snapshot. Anyone with the link can read; nobody can write without the owner token. */
export async function GET(_request: Request, { params }: Context) {
  const { id } = await params;
  if (!isValidLiveShareId(id)) return errorResponse(404, "Not found.");

  const now = Date.now();
  const record = await getLiveShareStore().get(id, now);
  if (record === null) return errorResponse(404, "Not found.");

  return jsonResponse(toLiveShareSnapshot(record, now));
}

type ApplyOutcome =
  | { ok: true; record: LiveShareRecord }
  | { ok: false; status: 400; error: string }
  | { ok: false; status: 409; error: string };

/**
 * Validates the body against the *stored* record's kind (never a type the
 * request claims), then applies it. A countdown body can't be applied to
 * a stopwatch share or vice versa.
 */
function applyUpdate(record: LiveShareRecord, body: unknown, now: number): ApplyOutcome {
  if (record.kind === "stopwatch") {
    const parsed = parseLiveStopwatchUpdate(body, { requireRevision: true });
    if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
    const applied = applyLiveStopwatchUpdate(record, parsed.value, now);
    return applied.ok ? applied : { ok: false, status: 409, error: "Stale revision." };
  }
  const parsed = parseLiveCountdownUpdate(body, { requireRevision: true });
  if (!parsed.ok) return { ok: false, status: 400, error: parsed.error };
  const applied = applyLiveCountdownUpdate(record, parsed.value, now);
  if (applied.ok) return applied;
  // 409s are expected, not failures: the owner client treats them as "nothing to do".
  return {
    ok: false,
    status: 409,
    error: applied.reason === "stale-revision" ? "Stale revision." : "This shared long break has already ended.",
  };
}

/** PUT — owner-only state update (pause/resume/reset/restart/complete). */
export async function PUT(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isValidLiveShareId(id)) return errorResponse(404, "Not found.");

  const token = readBearerToken(request.headers.get("authorization"));
  if (token === null) return errorResponse(401, "Owner token required.");

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(body.status, body.error);

  const now = Date.now();
  // Widened with `as` so TypeScript doesn't narrow it — it's assigned inside the callback.
  let failure = null as { status: number; error: string } | null;
  const { before, after } = await getLiveShareStore().update(id, now, (record) => {
    if (!verifyOwnerToken(token, record.ownerTokenHash)) {
      failure = { status: 403, error: "Not the owner of this live timer." };
      return null;
    }
    const outcome = applyUpdate(record, body.value, now);
    if (!outcome.ok) {
      failure = { status: outcome.status, error: outcome.error };
      return null;
    }
    return outcome.record;
  });

  if (before === null) return errorResponse(404, "Not found.");
  if (failure !== null) return errorResponse(failure.status, failure.error);
  if (after === null) return errorResponse(409, "Stale revision.");
  return jsonResponse(toLiveShareSnapshot(after, now));
}

/** DELETE — owner-only "stop sharing". The link stops working immediately. */
export async function DELETE(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isValidLiveShareId(id)) return errorResponse(404, "Not found.");

  const token = readBearerToken(request.headers.get("authorization"));
  if (token === null) return errorResponse(401, "Owner token required.");

  const store = getLiveShareStore();
  const now = Date.now();
  const record = await store.get(id, now);
  if (record === null) return emptyResponse();
  if (!verifyOwnerToken(token, record.ownerTokenHash)) return errorResponse(403, "Not the owner of this live timer.");

  await store.delete(id);
  return emptyResponse();
}
