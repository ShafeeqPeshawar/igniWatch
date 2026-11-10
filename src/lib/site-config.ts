export const siteConfig = {
  name: "igniWatch",
  tagline: "Time, focus, and the tools that hold a room's attention.",
  description:
    "igniWatch is a professional stopwatch, timer, and world clock platform built for classrooms, meetings, presentations, and focused work.",
  // Real production domain (igniwatch.com), deployed on a Hostinger VPS.
  // Feeds metadataBase (src/app/layout.tsx), every page's canonical URL
  // via relative-to-metadataBase resolution, the Open Graph URL, robots.ts's
  // sitemap reference, and every sitemap.ts entry — see docs/ARCHITECTURE.md,
  // Hosting, for the full history of this value.
  url: "https://igniwatch.com",
} as const;

export const primaryNav = [
  { label: "Stopwatch", href: "/stopwatch" },
  { label: "Timers", href: "/countdown-timer" },
  { label: "World Clock", href: "/world-clock" },
  { label: "Pomodoro", href: "/pomodoro-timer" },
] as const;

/**
 * Exact-match only — every `primaryNav` entry is a single, leaf-level
 * route with no nested sub-pages, so a prefix match is never needed and
 * would risk a false positive if a future route happened to share a
 * prefix. `pathname` is nullable to match `usePathname()`'s own type.
 */
export function isPrimaryNavItemActive(pathname: string | null, href: string): boolean {
  return pathname === href;
}
