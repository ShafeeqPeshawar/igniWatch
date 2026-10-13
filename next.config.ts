import type { NextConfig } from "next";
import { NON_CSP_SECURITY_HEADERS, SECURITY_HEADERS } from "./src/lib/security-headers";

const nextConfig: NextConfig = {
  // Phase 9G-A — a one-line removal of the default X-Powered-By header
  // (minor info-disclosure reduction), alongside the Tier 1 security
  // headers below.
  poweredByHeader: false,
  // Applied uniformly to every path (including /sw.js, /offline.html,
  // the manifest, and every tool route) — see src/lib/security-headers.ts
  // for the actual values and the reasoning behind each directive.
  //
  // Production gets the full list, Content-Security-Policy included,
  // completely unchanged from the already-reviewed Tier 1 policy.
  // `next dev` gets everything except CSP (see
  // NON_CSP_SECURITY_HEADERS' own comment for why): applying the
  // production CSP to development broke React's dev-mode eval()-based
  // debugging and Next's own dev-only inline styles, confirmed directly
  // against a running dev server — development is never exposed to real
  // users, so there is no production security being weakened here.
  async headers() {
    const headers = process.env.NODE_ENV === "production" ? SECURITY_HEADERS : NON_CSP_SECURITY_HEADERS;
    return [
      {
        source: "/:path*",
        headers: [...headers],
      },
    ];
  },
};

export default nextConfig;
