"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { isPrimaryNavItemActive, primaryNav } from "@/lib/site-config";

export function MobileNav() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        aria-label={open ? "Close menu" : "Open menu"}
        className="inline-flex h-10 w-10 items-center justify-center rounded-md border border-border text-foreground-muted transition-colors duration-150 hover:border-accent/40 hover:text-foreground"
      >
        {open ? (
          <X className="h-[18px] w-[18px]" aria-hidden="true" />
        ) : (
          <Menu className="h-[18px] w-[18px]" aria-hidden="true" />
        )}
      </button>

      {open && (
        <div
          id="mobile-nav-panel"
          className="absolute inset-x-0 top-16 border-b border-border bg-background px-6 py-4 shadow-md"
        >
          <nav aria-label="Primary">
            <ul className="flex flex-col gap-1">
              {primaryNav.map((item) => {
                const isActive = isPrimaryNavItemActive(pathname, item.href);
                return (
                  <li key={item.label}>
                    <Link
                      href={item.href}
                      onClick={() => setOpen(false)}
                      aria-current={isActive ? "page" : undefined}
                      // Same contrast fix as SiteHeader's desktop nav — see
                      // that file's comment for the full rationale. Text
                      // stays `text-foreground`; the orange moves to
                      // `decoration-accent` (underline colour only), so the
                      // active item's underline is still orange while the
                      // label text itself clears WCAG AA in both themes.
                      className={`flex items-center rounded-md px-3 py-2.5 text-[15px] text-foreground decoration-accent underline-offset-4 transition-colors duration-150 ${
                        isActive ? "font-semibold underline" : "font-medium hover:underline"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      )}
    </div>
  );
}
