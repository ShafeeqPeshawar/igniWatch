import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short, matching the shape established for Stopwatch,
// Countdown, Pomodoro, and World Clock — the primary intent behind
// /alarms is to set a working alarm or reminder, not read about them.
export function AlarmsSeoContent() {
  return (
    <section className="border-t border-border pb-14 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Free Online Alarm Clock &amp; Reminders</h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch is a fast, distraction-free browser alarm clock and reminder app — set once, daily, weekday, or
            custom recurring alarms, or a quick one-time reminder, with no download or account required.
          </p>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-foreground">Flexible recurrence</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Once, every day, weekdays, or any custom set of days — each alarm keeps its own label, sound, and ring
                duration.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Always accurate</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Next-occurrence times are computed fresh from your device&apos;s current time zone, so daylight saving
                changes are handled automatically.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Reminders for anything</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Jot down what to remember and schedule it for a specific date and time, or a duration from now like
                &ldquo;in 20 minutes&rdquo; — with an optional sound and browser notification.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Never lose track</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                An active reminder stays visible until you mark it Done; if you miss it, it&apos;s shown as Overdue so
                you can catch up whenever you&apos;re ready.
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">
              Wake-up alarms · Daily routines · Quick reminders · Medication times · Work shifts · Study sessions
            </p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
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
