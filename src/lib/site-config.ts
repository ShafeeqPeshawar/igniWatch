export const siteConfig = {
  name: "igniWatch",
  tagline: "Time, focus, and the tools that hold a room's attention.",
  description:
    "igniWatch is a professional stopwatch, timer, and world clock platform built for classrooms, meetings, presentations, and focused work.",
  // Placeholder until a production domain is chosen (see docs/ARCHITECTURE.md,
  // Hosting). Update before the first real deployment.
  url: "https://igniwatch.example",
} as const;

export const primaryNav = [
  { label: "Stopwatch", href: "/stopwatch" },
  { label: "Timers", href: "/countdown-timer" },
  { label: "World Clock", href: "/world-clock" },
  { label: "Pomodoro", href: "/pomodoro-timer" },
] as const;
