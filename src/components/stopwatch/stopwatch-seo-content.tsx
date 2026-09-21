import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short: the primary intent behind /stopwatch is to use the
// tool, not read about it. This exists to give the page unique, genuinely
// useful body content for SEO — not to maximize word count.
export function StopwatchSeoContent() {
  return (
    <section className="border-t border-border py-14 sm:py-16">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Free Online Stopwatch
          </h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch is a precise online stopwatch with lap timing, keyboard
            controls, and a distraction-free focus view — no download or
            account required.
          </p>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-foreground">Easy controls</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Start, pause, resume, and reset with one tap — or Space, L, and R from the keyboard.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Lap timing</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Record splits without stopping. Each lap keeps its own time alongside the running total.
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">
              Presentations · Training · Study · Exercise · Cooking · Meetings
            </p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
            Need to count down instead of up?{" "}
            <Link href="/countdown-timer" className="font-medium text-accent underline underline-offset-4">
              Try the countdown timer
            </Link>
            . Working in structured focus/break cycles?{" "}
            <Link href="/pomodoro-timer" className="font-medium text-accent underline underline-offset-4">
              Try the Pomodoro timer
            </Link>
            . Coordinating across time zones?{" "}
            <Link href="/world-clock" className="font-medium text-accent underline underline-offset-4">
              Check the world clock
            </Link>{" "}
            or{" "}
            <Link href="/time-zone-converter" className="font-medium text-accent underline underline-offset-4">
              convert a specific time
            </Link>
            .
          </p>
        </div>
      </Container>
    </section>
  );
}
