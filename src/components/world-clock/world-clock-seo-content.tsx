import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short, matching the shape established for Stopwatch,
// Countdown, and Pomodoro — the primary intent behind /world-clock is to
// check the time, not read about time zones.
export function WorldClockSeoContent() {
  return (
    <section className="border-t border-border pb-14 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Free Online World Clock</h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch is a fast, accurate world clock for checking the current local time across multiple cities and
            time zones — no download or account required.
          </p>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-foreground">Any city, instantly</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Search and save the cities you care about — daylight saving is handled automatically using standard
                time-zone data.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Always correct</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Offsets and time differences are computed for the exact moment you&apos;re viewing, not a fixed
                city-to-city assumption.
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">
              Remote teams · International meetings · Travel · Friends and family abroad · Distributed classrooms
            </p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
            Need to convert a future date and time instead of checking the current one?{" "}
            <Link href="/time-zone-converter" className="font-medium text-accent underline underline-offset-4">
              Use the time zone converter
            </Link>
            .
          </p>

          <p className="mt-4 text-sm text-foreground-muted">
            Need to time or schedule something instead?{" "}
            <Link href="/stopwatch" className="font-medium text-accent underline underline-offset-4">
              Try the stopwatch
            </Link>
            ,{" "}
            <Link href="/countdown-timer" className="font-medium text-accent underline underline-offset-4">
              the countdown timer
            </Link>
            , or{" "}
            <Link href="/pomodoro-timer" className="font-medium text-accent underline underline-offset-4">
              the Pomodoro timer
            </Link>
            .
          </p>
        </div>
      </Container>
    </section>
  );
}
