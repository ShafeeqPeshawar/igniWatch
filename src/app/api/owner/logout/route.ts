import { cookies } from "next/headers";
import { OWNER_COOKIE_OPTIONS } from "@/lib/owner-auth/owner-access";
import { OWNER_SESSION_COOKIE } from "@/lib/owner-auth/owner-session";
import { isSameOriginRequest, sameOriginHeadersOf } from "@/lib/owner-auth/request-origin";

const NO_STORE = { "Cache-Control": "no-store, max-age=0", "X-Robots-Tag": "noindex, nofollow" } as const;

/** POST /api/owner/logout: clears the session cookie and returns to the sign-in page. */
export async function POST(request: Request) {
  if (!isSameOriginRequest(sameOriginHeadersOf(request))) return new Response(null, { status: 403, headers: NO_STORE });
  (await cookies()).set(OWNER_SESSION_COOKIE, "", { ...OWNER_COOKIE_OPTIONS, maxAge: 0 });
  return new Response(null, { status: 303, headers: { ...NO_STORE, Location: "/owner/login?signed-out=1" } });
}
