import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { CountdownApp } from "@/components/countdown/countdown-app";
import { CountdownSeoContent } from "@/components/countdown/countdown-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Countdown Timer";
const description =
  "A precise online countdown timer with quick presets and a custom duration. Start, pause, resume, and go fullscreen — no sign-up required.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/countdown-timer" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/countdown-timer",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function CountdownTimerPage() {
  return (
    <>
      <PageVisitBeacon tool="countdown" />
      <CountdownApp />
      <CountdownSeoContent />
    </>
  );
}
