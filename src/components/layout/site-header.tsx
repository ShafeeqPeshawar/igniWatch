import Link from "next/link";
import { Container } from "@/components/ui/container";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { MobileNav } from "./mobile-nav";
import { primaryNav, siteConfig } from "@/lib/site-config";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur">
      <Container>
        <div className="relative flex h-16 items-center justify-between">
          <Link
            href="/"
            className="rounded-sm text-lg font-semibold tracking-tight text-foreground"
          >
            {siteConfig.name}
          </Link>

          <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
            {primaryNav.map((item) =>
              "href" in item ? (
                <Link
                  key={item.label}
                  href={item.href}
                  className="rounded-md px-3 py-2 text-sm text-foreground-muted transition-colors duration-150 hover:text-foreground"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  key={item.label}
                  aria-disabled="true"
                  className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-foreground-muted/70"
                >
                  {item.label}
                  <span className="rounded-full bg-border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-foreground-muted">
                    Soon
                  </span>
                </span>
              ),
            )}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <MobileNav />
          </div>
        </div>
      </Container>
    </header>
  );
}
