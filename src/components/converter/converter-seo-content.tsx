import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short, matching the shape established for every other
// tool — the primary intent behind /time-zone-converter is to convert a
// time, not read about time zones.
export function ConverterSeoContent() {
  return (
    <section className="border-t border-border pb-14 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Free Online Time Zone Converter</h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch converts a specific date and time between cities and time zones, with daylight saving handled
            automatically using standard time-zone data — no download or account required.
          </p>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-foreground">Any city, any date</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Convert from your local time or any searched city, for today, tomorrow, or any supported date.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Clock-change times handled explicitly</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Times that occur twice or don&apos;t exist because of a daylight-saving change are never silently
                guessed — you&apos;re always shown exactly what&apos;s happening.
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">
              International calls · Remote work · Travel planning · Scheduling meetings · Coordinating with family
              abroad
            </p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
            Need to see the current time around the world instead?{" "}
            <Link href="/world-clock" className="font-medium text-accent underline underline-offset-4">
              Open the world clock
            </Link>
            .
          </p>
        </div>
      </Container>
    </section>
  );
}
