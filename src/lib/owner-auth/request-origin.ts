/**
 * Same-origin check for state-changing POSTs (sign-in, sign-out, analytics
 * events). Pure: takes plain header values.
 *
 * - `Sec-Fetch-Site` (sent by every current browser) must be "same-origin".
 * - Without it, the `Origin` header's host must equal the request's `Host`.
 * - With neither, the request is refused. Browsers always send at least one
 *   of them on a POST, so this only refuses scripted cross-site posts.
 *
 * Together with the SameSite=Strict session cookie, this is the CSRF
 * protection for the owner endpoints.
 */
export function isSameOriginRequest(headers: { secFetchSite: string | null; origin: string | null; host: string | null }): boolean {
  if (headers.secFetchSite !== null) return headers.secFetchSite === "same-origin";
  if (!headers.origin || !headers.host) return false;
  try {
    return new URL(headers.origin).host === headers.host;
  } catch {
    return false;
  }
}

export function sameOriginHeadersOf(request: Request) {
  return {
    secFetchSite: request.headers.get("sec-fetch-site"),
    origin: request.headers.get("origin"),
    host: request.headers.get("host"),
  };
}
