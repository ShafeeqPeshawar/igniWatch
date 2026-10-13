import Link from "next/link";
import { Container } from "@/components/ui/container";
import { Button } from "@/components/ui/button";

/**
 * Phase 9G-A — replaces Next's own built-in default 404 UI (which ships
 * hardcoded inline styles, incompatible with a style-src 'self' CSP).
 * Rendered inside the existing root layout for any genuinely unmatched
 * route, so it inherits ThemeProvider/SiteHeader/SiteFooter/globals.css
 * exactly like every other page — no html/body/theme setup of its own.
 */
export default function NotFound() {
  return (
    <Container>
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-foreground">Page not found</h1>
        <p className="max-w-sm text-sm text-foreground-muted">
          The page you&apos;re looking for doesn&apos;t exist or may have moved.
        </p>
        <Button as={Link} href="/">
          Back to homepage
        </Button>
      </div>
    </Container>
  );
}
