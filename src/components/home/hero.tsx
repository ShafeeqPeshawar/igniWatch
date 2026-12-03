import { Button } from "@/components/ui/button";
import { Container } from "@/components/ui/container";
import { siteConfig } from "@/lib/site-config";
import { ClockPreview } from "./clock-preview";

export function Hero() {
  return (
    <section className="py-20 sm:py-28">
      <Container>
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-medium uppercase tracking-wide text-accent">
              Free online time tools
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              {siteConfig.tagline}
            </h1>
            <p className="mt-6 max-w-xl text-lg text-foreground-muted">
              {siteConfig.description}
            </p>
            <div className="mt-8">
              <Button as="a" href="#tools">
                Explore the tools
              </Button>
            </div>
          </div>

          <ClockPreview />
        </div>
      </Container>
    </section>
  );
}
