import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

/**
 * Phase 9B — the installability foundation. Next.js's native `manifest.ts`
 * route convention (not a static `manifest.json`, not a third-party
 * plugin) is auto-detected and served at `/manifest.webmanifest`, with the
 * `<link rel="manifest">` tag injected into every page's `<head>`
 * automatically — no wiring into `layout.tsx`'s `Metadata` needed.
 *
 * `icons` references the three static PWA icon PNGs under `public/icons/`,
 * generated from the product-owner-approved provisional master image
 * (`assets/branding/igniwatch-pwa-master.png` — a circular clock/watch
 * face, igniWatch orange/gold gradient, minimal hour markers, no numbers,
 * no wordmark; kept as a source asset for future icon regeneration, never
 * served — not under `public/`).
 * `favicon.ico` remains a separate, untouched, pre-existing brand asset,
 * never repurposed as a PWA icon. The `purpose: "maskable"` icon is a
 * genuinely distinct export, not the standard icon relabeled — the
 * master's own artwork occupies ~89% of its canvas (measured via its
 * trimmed content bounding box), which exceeds the ~80%-diameter maskable
 * safe zone, so it was re-composed with extra padding (content shrunk to
 * ~65% of the canvas, centered) before being exported at 512×512, keeping
 * the clock ring/hour markers/hands/spark safely clear of common circular
 * and squircle OS mask shapes. See docs/ARCHITECTURE.md, "Phase 9B," for
 * the exact generation steps and the remaining Apple-touch-icon note
 * (`src/app/apple-icon.png`, Next's own file-convention, not referenced
 * here).
 *
 * `background_color`/`theme_color` reuse the light theme's own existing
 * design tokens (`globals.css`'s `--background`/`--accent`) rather than
 * inventing new colors — the manifest spec has no notion of a dark-mode
 * variant, so one static pair is the correct, accepted limitation, not an
 * oversight.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: siteConfig.name,
    short_name: siteConfig.name,
    description: siteConfig.description,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#faf9f7",
    theme_color: "#e2622b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
