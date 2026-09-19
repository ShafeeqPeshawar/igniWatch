import { Container } from "@/components/ui/container";
import { siteConfig } from "@/lib/site-config";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <Container>
        <div className="flex flex-col items-center justify-between gap-4 py-8 text-sm text-foreground-muted sm:flex-row">
          <p>
            &copy; {new Date().getFullYear()} {siteConfig.name}. All rights
            reserved.
          </p>
          <p className="text-foreground-muted/80">
            Built for focus, precision, and the moments that need a clock
            everyone can trust.
          </p>
        </div>
      </Container>
    </footer>
  );
}
