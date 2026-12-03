import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { CountdownApp } from "@/components/countdown/countdown-app";
import { CountdownSeoContent } from "@/components/countdown/countdown-seo-content";
import { siteConfig } from "@/lib/site-config";

// "Online Countdown Timer" in the title, matching /stopwatch's "Online
// Stopwatch"; the visible h1 stays the plain label "Countdown Timer"
// (docs/SEO.md, "Visible label vs. SEO phrasing").
const title = "Online Countdown Timer";
const description =
  "A free online countdown timer with quick presets or an exact duration. Go fullscreen, and share a live countdown by link or QR code. No sign-up needed.";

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
