import { afterEach, describe, expect, it, vi } from "vitest";
import { CONTENT_SECURITY_POLICY, NON_CSP_SECURITY_HEADERS, PERMISSIONS_POLICY, SECURITY_HEADERS } from "./security-headers";
import nextConfig from "../../next.config";

describe("CONTENT_SECURITY_POLICY — Phase 9G-A Tier 1 baseline", () => {
  const directives = CONTENT_SECURITY_POLICY.split("; ");

  it("contains exactly the approved Tier 1 directives, in order", () => {
    expect(directives).toEqual([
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
    ]);
  });

  it("never includes 'unsafe-eval' anywhere in the policy", () => {
    expect(CONTENT_SECURITY_POLICY).not.toContain("unsafe-eval");
  });

  it("never includes a wildcard source", () => {
    expect(CONTENT_SECURITY_POLICY).not.toContain("*");
  });

  it("style-src stays 'self'-only — no accidental 'unsafe-inline' relaxation", () => {
    expect(directives.find((d) => d.startsWith("style-src"))).toBe("style-src 'self'");
  });

  it("script-src is exactly 'self' and 'unsafe-inline' — no accidental widening", () => {
    expect(directives.find((d) => d.startsWith("script-src"))).toBe("script-src 'self' 'unsafe-inline'");
  });

  it("frame-ancestors is 'none', replacing X-Frame-Options", () => {
    expect(directives).toContain("frame-ancestors 'none'");
  });

  it("object-src is 'none'", () => {
    expect(directives).toContain("object-src 'none'");
  });

  it("every directive other than script-src is 'self'-only, with no other keyword source", () => {
    for (const directive of directives) {
      if (directive.startsWith("script-src")) continue;
      if (directive.startsWith("frame-ancestors") || directive.startsWith("object-src")) continue;
      expect(directive.endsWith("'self'")).toBe(true);
    }
  });
});

describe("PERMISSIONS_POLICY — Phase 9G-A Tier 1 baseline", () => {
  it("allows fullscreen for this origin only (Focus Workspace's real Fullscreen API usage)", () => {
    expect(PERMISSIONS_POLICY).toContain("fullscreen=(self)");
  });

  it("denies every feature this app does not use", () => {
    for (const feature of ["camera", "microphone", "geolocation", "payment", "usb"]) {
      expect(PERMISSIONS_POLICY).toContain(`${feature}=()`);
    }
  });
});

describe("SECURITY_HEADERS — the exact list applied to every route", () => {
  it("contains exactly the five approved headers, in order", () => {
    expect(SECURITY_HEADERS.map((header) => header.key)).toEqual([
      "Content-Security-Policy",
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
      "Strict-Transport-Security",
    ]);
  });

  it("X-Content-Type-Options is exactly nosniff", () => {
    expect(SECURITY_HEADERS.find((header) => header.key === "X-Content-Type-Options")?.value).toBe("nosniff");
  });

  it("Referrer-Policy is exactly strict-origin-when-cross-origin", () => {
    expect(SECURITY_HEADERS.find((header) => header.key === "Referrer-Policy")?.value).toBe(
      "strict-origin-when-cross-origin",
    );
  });

  it("never includes an X-Frame-Options entry (frame-ancestors in the CSP covers it instead)", () => {
    expect(SECURITY_HEADERS.some((header) => header.key === "X-Frame-Options")).toBe(false);
  });

  it("Strict-Transport-Security is exactly max-age=3600 — the deliberately short, pre-launch burn-in value", () => {
    expect(SECURITY_HEADERS.find((header) => header.key === "Strict-Transport-Security")?.value).toBe(
      "max-age=3600",
    );
  });

  it("Strict-Transport-Security never includes includeSubDomains or preload", () => {
    const value = SECURITY_HEADERS.find((header) => header.key === "Strict-Transport-Security")?.value ?? "";
    expect(value).not.toContain("includeSubDomains");
    expect(value).not.toContain("preload");
  });
});

describe("NON_CSP_SECURITY_HEADERS — the development-mode list (Phase 9G dev-CSP fix; HSTS excluded since this security-headers implementation)", () => {
  it("contains exactly the three non-CSP, non-HSTS headers, in order", () => {
    expect(NON_CSP_SECURITY_HEADERS.map((header) => header.key)).toEqual([
      "X-Content-Type-Options",
      "Referrer-Policy",
      "Permissions-Policy",
    ]);
  });

  it("never includes Content-Security-Policy", () => {
    expect(NON_CSP_SECURITY_HEADERS.some((header) => header.key === "Content-Security-Policy")).toBe(false);
  });

  it("never includes Strict-Transport-Security", () => {
    expect(NON_CSP_SECURITY_HEADERS.some((header) => header.key === "Strict-Transport-Security")).toBe(false);
  });

  it("every other header's value is identical to its SECURITY_HEADERS counterpart — development isn't silently drifting from production for the headers it does send", () => {
    for (const header of NON_CSP_SECURITY_HEADERS) {
      expect(header.value).toBe(SECURITY_HEADERS.find((prod) => prod.key === header.key)?.value);
    }
  });
});

describe("next.config.ts — environment-conditional headers, production CSP unchanged (Phase 9G dev-CSP fix)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("disables the X-Powered-By header", () => {
    expect(nextConfig.poweredByHeader).toBe(false);
  });

  it("sends the full SECURITY_HEADERS list, Content-Security-Policy included, in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const rules = await nextConfig.headers?.();
    expect(rules).toEqual([{ source: "/:path*", headers: SECURITY_HEADERS }]);
  });

  it("sends only NON_CSP_SECURITY_HEADERS — no Content-Security-Policy — outside production", async () => {
    vi.stubEnv("NODE_ENV", "development");
    const rules = await nextConfig.headers?.();
    expect(rules).toEqual([{ source: "/:path*", headers: NON_CSP_SECURITY_HEADERS }]);
  });
});
