"use client";

import { useEffect, useLayoutEffect } from "react";
import { Button } from "@/components/ui/button";
import { ThemeScript, THEME_STORAGE_KEY } from "@/components/theme/theme-script";
import { geistSans, geistMono } from "@/lib/fonts";
import "./globals.css";

/**
 * Phase 9G-A — replaces Next's own built-in default global-error UI
 * (which ships hardcoded inline styles, incompatible with a style-src
 * 'self' CSP). Error boundaries must be Client Components, and
 * global-error specifically must define its own <html>/<body> — it
 * replaces the root layout entirely for an error thrown in the root
 * layout itself, so nothing from layout.tsx (ThemeProvider, SiteHeader,
 * globals.css's own import, the font variables) can be assumed present.
 * `error` is now destructured (see the logging effect below) purely to
 * log it — the visible fallback UI still never shows the user any part
 * of it, to avoid leaking implementation detail.
 *
 * `reset()` re-renders this boundary's children without
 * re-fetching; a link home is offered alongside it since reset() alone
 * may not resolve a persistent error. That link is a native `<a>`, not
 * `next/link` — human testing found next/link's client-side navigation
 * silently did nothing when the crashed URL was already "/" (the App
 * Router treats same-URL navigation as a no-op, since it has no way to
 * know the currently-rendered tree is this fallback rather than the real
 * page); a native anchor always performs a real navigation, which is
 * also the pattern Next's own built-in default global-error UI uses for
 * both of its actions (a plain form submit, and window.history.back()/
 * window.location.href), never next/link or router.push().
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Logs this boundary's own error once per occurrence — the smallest
  // deliberate record beyond React's own incidental console output
  // (which already happens regardless of this effect). Development logs
  // `error.message` alongside `digest` (when Next assigns one) since
  // there's no other user's session to protect locally. Production
  // deliberately logs only a generic message plus `digest` — never
  // `error.message`/`error.stack` — since `digest` is Next's own
  // purpose-built, documented-safe correlation ID, while the message/
  // stack could otherwise surface internal implementation detail into a
  // production user's own console. No remote reporting, no new file: if
  // a real monitoring service is ever added, this is the one line that
  // would change.
  useEffect(() => {
    if (process.env.NODE_ENV === "production") {
      console.error("igniWatch: an unexpected error occurred", {
        ...(error.digest ? { digest: error.digest } : {}),
      });
    } else {
      console.error("igniWatch: an unexpected error occurred", {
        message: error.message,
        ...(error.digest ? { digest: error.digest } : {}),
      });
    }
  }, [error]);

  // `<ThemeScript />` below is a real, literal <script> tag only when this
  // document reaches the browser via a fresh parse — e.g. the root layout
  // throwing during the server's own render of a request, so this file's
  // output is what the browser actually parses. For the error this file
  // exists to recover from here (a client-side render error caught by
  // React well after the original page already loaded and ran its own,
  // already-executed ThemeScript once), this component mounts via a
  // client-side commit instead: dangerouslySetInnerHTML sets .innerHTML,
  // and per the HTML spec a <script> inserted that way — never parsed by
  // the browser itself — does not execute. ThemeScript staying in <head>
  // below is still correct for the server-originating case; this effect
  // is what covers the client-originating one, duplicating ThemeScript's
  // own tiny restoration logic as real, running JS instead of a second
  // inert script tag — the same reasoning public/offline.html's own
  // duplicated copy of this exact logic already documents, for the
  // identical reason (a context ThemeScript's normal delivery can't
  // reach). useLayoutEffect (not useEffect) applies it synchronously
  // after this commit but before the browser paints, so there's no
  // visible flash of the wrong theme. Only ever runs on the client —
  // never during any server render — so it carries none of the
  // render-body document/localStorage access that caused the Phase 9F
  // hydration-mismatch bug in ThemeProvider; this doesn't change what
  // renders at all, only an already-suppressHydrationWarning-covered DOM
  // attribute, as a side effect.
  useLayoutEffect(() => {
    try {
      const stored = localStorage.getItem(THEME_STORAGE_KEY);
      const theme =
        stored === "light" || stored === "dark"
          ? stored
          : window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light";
      document.documentElement.classList.toggle("dark", theme === "dark");
    } catch {
      // Storage/matchMedia may be unavailable; theme falls back to light.
    }
  }, []);

  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full`} suppressHydrationWarning>
      <head>
        <title>Something went wrong · igniWatch</title>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground antialiased">
        <main className="flex flex-1 flex-col items-center justify-center gap-4 px-6 py-16 text-center">
          <h1 className="text-2xl font-semibold text-foreground">Something went wrong</h1>
          <p className="max-w-sm text-sm text-foreground-muted">
            An unexpected error occurred. You can try again, or head back to the homepage.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <Button type="button" onClick={() => reset()}>
              Try again
            </Button>
            <Button as="a" href="/" variant="secondary">
              Back to homepage
            </Button>
          </div>
        </main>
      </body>
    </html>
  );
}
