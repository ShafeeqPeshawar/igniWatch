import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { PomodoroApp } from "@/components/pomodoro/pomodoro-app";
import { PomodoroSeoContent } from "@/components/pomodoro/pomodoro-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Pomodoro Timer";
const description =
  "A precise online Pomodoro timer with focus and break cycles, Classic and Deep Work presets, and a custom session builder — no sign-up required.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/pomodoro-timer" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/pomodoro-timer",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function PomodoroTimerPage() {
  return (
    <>
      <PageVisitBeacon tool="pomodoro" />
      <PomodoroApp />
      <PomodoroSeoContent />
    </>
  );
}
