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
              Coming soon
            </p>
            <h1 className="mt-4 text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              {siteConfig.tagline}
            </h1>
            <p className="mt-6 max-w-xl text-lg text-foreground-muted">
              {siteConfig.description}
            </p>
            <div className="mt-8">
              <Button as="a" href="#preview">
                See what&apos;s coming
              </Button>
            </div>
          </div>

          <div>
            <ClockPreview />
            <p className="mt-4 text-center text-sm text-foreground-muted">
              A preview of igniWatch&apos;s visual direction — not a working
              clock yet.
            </p>
          </div>
        </div>
      </Container>
    </section>
  );
}
