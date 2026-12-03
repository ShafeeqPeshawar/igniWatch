"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Container } from "@/components/ui/container";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { OfflineIndicator } from "@/components/pwa/offline-indicator";
import { MobileNav } from "./mobile-nav";
import { isPrimaryNavItemActive, primaryNav, siteConfig } from "@/lib/site-config";

// A Client Component purely to read `usePathname()` for the active-nav
// highlight below — everything else here is as static as before.
// `usePathname()` reflects the actual route being rendered on both the
// server (during static generation, Next's own app-router context) and
// the client's first paint, so there's no hydration-mismatch risk the
// way a `localStorage`/`Date.now()`-derived value would have (see
// docs/ARCHITECTURE.md's several Phase 6/9 hydration-safety writeups for
// why that distinction matters in this codebase specifically).
export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <Container>
        <div className="relative flex h-16 items-center justify-between">
          <Link
            href="/"
            // 22px on phones, 24px from the desktop-nav breakpoint (md).
            // The h-16 bar keeps the header height unchanged.
            className="rounded-sm text-[22px] leading-7 font-semibold tracking-tight text-foreground md:text-2xl md:leading-8"
          >
            {siteConfig.name}
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {primaryNav.map((item) => {
              const isActive = isPrimaryNavItemActive(pathname, item.href);
              return (
                <Link
                  key={item.label}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  // Contrast fix: the label text is always `text-foreground`
                  // now (≈16:1 against the page background in both themes),
                  // never `text-accent` — `--accent` is documented in
                  // globals.css as a 3:1-only token (icons/large/decorative
                  // text), which measured ~3.3:1 here in light mode, below
                  // WCAG AA's 4.5:1 for this 15px text. The orange is kept
                  // exactly where it was visually (the underline) via
                  // `decoration-accent`, a separate Tailwind utility for
                  // underline *color* independent of text color — the
                  // underline is a non-text UI indicator (WCAG 1.4.11,
                  // 3:1 minimum), which `--accent` already satisfies in
                  // both themes, so moving it off the text and onto only
                  // the decoration resolves the contrast failure without
                  // introducing a new colour token.
                  className={`rounded-md px-3 py-2 text-[15px] text-foreground decoration-accent underline-offset-4 transition-colors duration-150 ${
                    isActive ? "font-semibold underline" : "font-medium hover:underline"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <OfflineIndicator />
            <ThemeToggle />
            <MobileNav />
          </div>
        </div>
      </Container>
    </header>
  );
}
