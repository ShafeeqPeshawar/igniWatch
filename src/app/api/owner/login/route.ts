import { cookies } from "next/headers";
import { resolveClientKey } from "@/lib/live-share/rate-limit";
import { getOwnerAuthConfig, OWNER_COOKIE_OPTIONS } from "@/lib/owner-auth/owner-access";
import {
  createOwnerSessionToken,
  OWNER_PASSWORD_MAX_LENGTH,
  OWNER_SESSION_COOKIE,
  OWNER_SESSION_TTL_MS,
  verifyOwnerPassword,
} from "@/lib/owner-auth/owner-session";
import { getOwnerLoginRateLimiter } from "@/lib/owner-auth/rate-limits";
import { isSameOriginRequest, sameOriginHeadersOf } from "@/lib/owner-auth/request-origin";

const NO_STORE = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" } as const;

/** 303 (POST → GET) back to a same-site path. Never to a caller-supplied URL. */
function seeOther(path: "/owner/analytics" | `/owner/login?error=${string}`): Response {
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: path } });
}

/**
 * POST /api/owner/login: the sign-in form's target. On success, sets the
 * HttpOnly, SameSite=Strict session cookie and redirects to the dashboard.
 * On failure, redirects back with a generic error that never says whether
 * the password or the configuration was the problem.
 */
export async function POST(request: Request) {
  if (!isSameOriginRequest(sameOriginHeadersOf(request))) return new Response(null, { status: 403, headers: NO_STORE });

  const config = getOwnerAuthConfig();
  if (!config) return seeOther("/owner/login?error=unavailable");

  const decision = getOwnerLoginRateLimiter().consume(resolveClientKey(request.headers.get("x-forwarded-for")), Date.now());
  if (!decision.allowed) return seeOther("/owner/login?error=rate");

  let password = "";
  try {
    const form = await request.formData();
    const value = form.get("password");
    if (typeof value === "string") password = value;
  } catch {
    password = "";
  }
  if (password.length === 0 || password.length > OWNER_PASSWORD_MAX_LENGTH || !(await verifyOwnerPassword(password, config.passwordHash))) {
    return seeOther("/owner/login?error=invalid");
  }

  (await cookies()).set(OWNER_SESSION_COOKIE, createOwnerSessionToken(config, Date.now()), {
    ...OWNER_COOKIE_OPTIONS,
    maxAge: OWNER_SESSION_TTL_MS / 1000,
  });
  return seeOther("/owner/analytics");
}
