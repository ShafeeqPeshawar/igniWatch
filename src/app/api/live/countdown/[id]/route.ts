import {
  applyLiveCountdownUpdate,
  isValidLiveShareId,
  parseLiveCountdownUpdate,
  toLiveCountdownSnapshot,
} from "@/lib/live-share/live-countdown";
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

  return jsonResponse(toLiveCountdownSnapshot(record, now));
}

/** PUT — owner-only state update (pause/resume/reset/restart/complete). */
export async function PUT(request: Request, { params }: Context) {
  const { id } = await params;
  if (!isValidLiveShareId(id)) return errorResponse(404, "Not found.");

  const token = readBearerToken(request.headers.get("authorization"));
  if (token === null) return errorResponse(401, "Owner token required.");

  const body = await readJsonBody(request);
  if (!body.ok) return errorResponse(body.status, body.error);

  const parsed = parseLiveCountdownUpdate(body.value, { requireRevision: true });
  if (!parsed.ok) return errorResponse(400, parsed.error);

  const now = Date.now();
  // Widened with `as` so TypeScript doesn't narrow it to "ok" — it's assigned inside the callback.
  let outcome = "ok" as "forbidden" | "stale" | "ended" | "ok";
  const { before, after } = await getLiveShareStore().update(id, now, (record) => {
    if (!verifyOwnerToken(token, record.ownerTokenHash)) {
      outcome = "forbidden";
      return null;
    }
    const applied = applyLiveCountdownUpdate(record, parsed.value, now);
    if (!applied.ok) {
      outcome = applied.reason === "stale-revision" ? "stale" : "ended";
      return null;
    }
    return applied.record;
  });

  if (before === null) return errorResponse(404, "Not found.");
  if (outcome === "forbidden") return errorResponse(403, "Not the owner of this live timer.");
  // 409s are expected, not failures: the owner client treats them as "nothing to do".
  if (outcome === "ended") return errorResponse(409, "This shared long break has already ended.");
  if (outcome === "stale" || after === null) return errorResponse(409, "Stale revision.");
  return jsonResponse(toLiveCountdownSnapshot(after, now));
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
