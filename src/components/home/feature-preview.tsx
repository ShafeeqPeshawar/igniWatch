import Link from "next/link";
import { AlarmClock, ArrowLeftRight, Focus, Globe2, Hourglass, Timer, Waves } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";

const categories = [
  {
    icon: Timer,
    label: "Stopwatch",
    description: "Precise, distraction-free timing with lap history.",
    href: "/stopwatch",
  },
  {
    icon: Hourglass,
    label: "Timers",
    description: "A countdown timer with quick presets and focus view.",
    href: "/countdown-timer",
  },
  {
    icon: Globe2,
    label: "World Clock",
    description: "Live local time across the cities you care about.",
    href: "/world-clock",
  },
  {
    icon: Focus,
    label: "Pomodoro",
    description: "Structured focus and break cycles, done right.",
    href: "/pomodoro-timer",
  },
  {
    icon: ArrowLeftRight,
    label: "Time Zone Converter",
    description: "Convert a date and time between cities, DST included.",
    href: "/time-zone-converter",
  },
  {
    icon: AlarmClock,
    label: "Alarms",
    description: "Once, daily, weekday, or custom recurring alarms.",
    href: "/alarms",
  },
  {
    icon: Waves,
    label: "Ambient Sounds",
    description: "Calming Rain, Wind, and Breeze for focus and breaks.",
    href: "/ambient-sounds",
  },
] as const;

export function FeaturePreview() {
  return (
    <section id="preview" className="py-16 sm:py-24">
      <Container>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground">
          What&apos;s coming to igniWatch
        </h2>
        <p className="mt-2 max-w-2xl text-foreground-muted">
          The stopwatch, countdown timer, Pomodoro timer, world clock, time
          zone converter, and alarms are live, with ambient sounds now
          underway. More tools are in active development, each getting its
          own focused, fast, fully accessible page.
        </p>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map(({ icon: Icon, label, description, href }) => {
            const cardContent = (
              <>
                <Icon className="h-6 w-6 text-accent" aria-hidden="true" />
                <h3 className="mt-4 text-base font-semibold text-foreground">
                  {label}
                </h3>
                <p className="mt-1 text-sm text-foreground-muted">
                  {description}
                </p>
              </>
            );

            return href ? (
              <Card key={label} as={Link} href={href} className="transition-colors duration-150 hover:border-accent/40">
                {cardContent}
              </Card>
            ) : (
              <Card key={label}>{cardContent}</Card>
            );
          })}
        </div>
      </Container>
    </section>
  );
}
