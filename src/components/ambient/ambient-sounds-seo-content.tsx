import Link from "next/link";
import { Container } from "@/components/ui/container";

// Deliberately short, matching the shape established for every other tool
// page. Phase 8A: no playback is functional yet (no audio asset exists —
// see docs/ARCHITECTURE.md, "Phase 8A"), so this copy describes the
// catalogue and the intended experience honestly without claiming a
// working player exists today.
export function AmbientSoundsSeoContent() {
  return (
    <section className="border-t border-border pb-14 pt-10 sm:pb-16 sm:pt-12">
      <Container>
        <div className="mx-auto max-w-xl">
          <h2 className="text-lg font-semibold tracking-tight text-foreground">Calming Background Sounds for Focus</h2>
          <p className="mt-3 text-sm text-foreground-muted">
            igniWatch is building a small library of calming ambient sounds — Rain, Wind, and Breeze — for focus and
            break sessions, with simple volume and mute control once playback is available.
          </p>

          <div className="mt-8">
            <p className="text-sm font-semibold text-foreground">Useful for</p>
            <p className="mt-1 text-sm text-foreground-muted">Focus sessions · Study breaks · Quiet background ambiance</p>
          </div>

          <p className="mt-8 text-sm text-foreground-muted">
            Looking for a timer to pair it with?{" "}
            <Link href="/pomodoro-timer" className="font-medium text-accent underline underline-offset-4">
              Try the Pomodoro timer
            </Link>
            {" "}or{" "}
            <Link href="/countdown-timer" className="font-medium text-accent underline underline-offset-4">
              the countdown timer
            </Link>
            .
          </p>
        </div>
      </Container>
    </section>
  );
}
