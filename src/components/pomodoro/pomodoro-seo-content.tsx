import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short, matching the approach established for Countdown and
// Stopwatch — the primary intent behind /pomodoro-timer is to run a focus
// session, not read about the technique.
export function PomodoroSeoContent() {
  return (
    <section className="border-t border-border pb-14 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">
            Free Online Pomodoro Timer
          </h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch is a precise Pomodoro timer with focus and break
            cycles, Classic and Deep Work presets, and a custom session
            builder — no download or account required.
          </p>

          <dl className="mt-8 grid gap-6 sm:grid-cols-2">
            <div>
              <dt className="text-sm font-semibold text-foreground">Presets or custom</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Classic (25/5) and Deep Work (50/10), or set your own focus, break, and session lengths.
              </dd>
            </div>
            <div>
              <dt className="text-sm font-semibold text-foreground">Your pace</dt>
              <dd className="mt-1 text-sm text-foreground-muted">
                Phases advance automatically or wait for you to start each one — your choice.
              </dd>
            </div>
          </dl>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">
              Studying · Programming · Writing · Office work · Teaching prep · Deep work sessions
            </p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
            Just need a single timer instead of focus/break cycles?{" "}
            <Link href="/countdown-timer" className="font-medium text-accent underline underline-offset-4">
              Try the countdown timer
            </Link>
            . Working with a remote or international team?{" "}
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
