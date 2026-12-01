/**
 * Small, shared HTTP helpers for the live-share route handlers. Every
 * response is `no-store` (live state must never be served from any
 * cache) and `noindex` (share links are private capabilities, not
 * content).
 */
import { LIVE_SHARE_MAX_BODY_BYTES } from "./live-countdown";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow",
} as const;

export function jsonResponse(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: NO_STORE_HEADERS });
}

export function errorResponse(status: number, error: string): Response {
  return jsonResponse({ error }, status);
}

export function emptyResponse(status = 204): Response {
  return new Response(null, { status, headers: NO_STORE_HEADERS });
}

/** Reads a small JSON body; null on oversize/invalid JSON. */
export async function readJsonBody(request: Request): Promise<{ ok: true; value: unknown } | { ok: false; status: number; error: string }> {
  const declaredLength = Number(request.headers.get("content-length") ?? "0");
  if (declaredLength > LIVE_SHARE_MAX_BODY_BYTES) return { ok: false, status: 413, error: "Body too large." };
  const text = await request.text();
  if (text.length > LIVE_SHARE_MAX_BODY_BYTES) return { ok: false, status: 413, error: "Body too large." };
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Body must be valid JSON." };
  }
}
