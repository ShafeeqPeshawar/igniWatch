// Phase 9G-A — Tier 1 baseline security headers. A plain, framework-
// independent constant module (next.config.ts imports this rather than
// defining the values inline), so the actual header/CSP values are
// unit-tested the same way every other policy decision in this codebase
// already is (service-worker-policy.ts) rather than existing only inside
// next.config.ts, which nothing in this project's test suite executes.
//
// Deliberately conservative for this first round: script-src keeps
// 'unsafe-inline' because Next.js's own per-page RSC hydration payload
// (an inline <script> whose content is genuinely different per route and
// per build) can't be covered by a fixed hash, and a per-request nonce
// would require opting the whole app out of static generation — an
// explicitly out-of-scope architectural change for this round. Every
// other directive is a genuine 'self'-only restriction with no escape
// hatch, confirmed against this app's actual runtime footprint: zero
// external network origins anywhere in the app, self-hosted fonts
// (next/font), same-origin Ambient audio, same-origin icons/manifest,
// and — verified directly against this app's own actual built HTML for
// every real route, not assumed — zero inline style="" attributes or
// <style> tags anywhere. The one known, accepted exception is Next.js's
// own internal, non-overridable 500-page static fallback
// (_global-error.html — a framework-owned artifact distinct from this
// app's own src/app/global-error.tsx, which is itself inline-style-free)
// — see docs/ARCHITECTURE.md's Phase 9G-A writeup for the full
// investigation. It is documented, accepted residual risk, not something
// this file attempts to silently work around by weakening style-src.
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self'",
  "img-src 'self'",
  "font-src 'self'",
  "media-src 'self'",
  "connect-src 'self'",
  "manifest-src 'self'",
  "worker-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join("; ");

export const PERMISSIONS_POLICY =
  "fullscreen=(self), camera=(), microphone=(), geolocation=(), payment=(), usb=()";

export type SecurityHeader = { key: string; value: string };

/**
 * Applied to every route in production (see next.config.ts's
 * `headers()`), including `/sw.js`, `/offline.html`, the manifest, and
 * every tool page — a single uniform policy, not a per-route carve-out,
 * since this app has no route whose actual resource needs differ from
 * the baseline above.
 *
 * `Strict-Transport-Security` was added ahead of the v1.0 launch with a
 * deliberately short `max-age=3600` (1 hour), not the eventual
 * standard-length value — `siteConfig.url` is still a placeholder and
 * this header has never been exercised against a real production HTTPS
 * deployment, so a short burn-in window limits the damage if HTTPS turns
 * out to be misconfigured for the real domain once chosen (an HSTS
 * policy a browser has already cached is far harder for an affected
 * visitor to escape than an ordinary certificate warning). Raise this to
 * the standard one-year value only once the real domain has run stably
 * over HTTPS for a meaningful period. `includeSubDomains` and `preload`
 * are both deliberately omitted for the same reason, plus their own:
 * `includeSubDomains` would enforce HTTPS on subdomains that don't exist
 * yet (a future backend subdomain, for instance — see docs/ROADMAP.md's
 * Phase 10+ entry), and `preload` submission is a browser-vendor-
 * maintained list that's notoriously slow to reverse. Neither should be
 * revisited before the real domain and full subdomain structure are
 * both known and confirmed HTTPS-ready.
 */
export const SECURITY_HEADERS: readonly SecurityHeader[] = [
  { key: "Content-Security-Policy", value: CONTENT_SECURITY_POLICY },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: PERMISSIONS_POLICY },
  { key: "Strict-Transport-Security", value: "max-age=3600" },
];

/**
 * The subset of SECURITY_HEADERS safe to apply in `next dev` too — every
 * header except Content-Security-Policy and Strict-Transport-Security.
 * `next dev`'s own tooling (React's development-mode eval()-based stack
 * traces, Fast Refresh, dev-only inline style injection) needs
 * `'unsafe-eval'`/`'unsafe-inline'` this project's reviewed production
 * CSP deliberately doesn't grant; rather than maintain a second, dev-only
 * CSP string that could drift from the real one and still wouldn't be
 * testing what production actually sends, development simply runs with
 * no CSP at all — a local-only environment never exposed to real users,
 * where this header provides no protective value to weigh against the
 * dev-tooling breakage it causes. `Strict-Transport-Security` is excluded
 * for a different, HSTS-specific reason: browsers only ever honor it over
 * a genuinely secure connection, so sending it over `next dev`'s plain
 * HTTP would already be inert in the ordinary `localhost` case — but
 * omitting it here entirely avoids relying on that nuance, since a local
 * dev server occasionally proxied over HTTPS (e.g. a tunneling tool)
 * could otherwise have the policy cached by a visiting browser for that
 * dev hostname, with no corresponding production benefit to justify the
 * risk. The other two headers carry no such conflict, so they still apply
 * in development, keeping production and development as close to
 * identical as the CSP/HSTS constraints allow.
 */
export const NON_CSP_SECURITY_HEADERS: readonly SecurityHeader[] = SECURITY_HEADERS.filter(
  (header) => header.key !== "Content-Security-Policy" && header.key !== "Strict-Transport-Security",
);
