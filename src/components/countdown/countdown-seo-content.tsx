import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short, matching the approach approved during the
// Stopwatch's SEO refinement (see docs/SEO.md) — the primary intent behind
// /countdown-timer is to use the tool, not read about it.
export function CountdownSeoContent() {
  return (
    <section className="border-t border-border pb-14 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Free Online Countdown Timer
          </h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch is a precise online countdown timer with quick presets,
            a custom duration, a distraction-free focus view, and live
            sharing — no download or account required.
          </p>

          <section aria-labelledby="countdown-example-heading" className="mt-8">
            <h3 id="countdown-example-heading" className="text-sm font-semibold text-foreground">
              Example: a 15-minute break your learners can follow
            </h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-foreground-muted marker:text-foreground-muted">
              <li>Choose the <strong className="font-medium text-foreground">15 min</strong> preset and press <strong className="font-medium text-foreground">Start</strong>.</li>
              <li>Select <strong className="font-medium text-foreground">Share live timer</strong> to get a link and a QR code.</li>
              <li>Show the QR code on the screen, or paste the link into your class chat.</li>
              <li>
                Learners scan or tap it and see the same countdown on their phones. If you pause or
                restart, their screens follow within a few seconds; only you can control the timer.
              </li>
            </ol>
          </section>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-foreground">Presets or precise</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Pick a common duration in one tap, or set hours, minutes, and seconds exactly.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Focus view</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Go fullscreen for a large, distraction-free countdown — ideal for presenting.
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">
              Presentations · Class and training breaks · Cooking · Study sessions · Exercise intervals · Meetings · Exams
            </p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
            Need to time something instead of counting down?{" "}
            <Link href="/stopwatch" className="font-medium text-accent underline underline-offset-4">
              Try the stopwatch
            </Link>
            . Working in focus/break cycles?{" "}
            <Link href="/pomodoro-timer" className="font-medium text-accent underline underline-offset-4">
              Try the Pomodoro timer
            </Link>
            . Scheduling across time zones?{" "}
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
