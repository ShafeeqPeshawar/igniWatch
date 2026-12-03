import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { WorldClockApp } from "@/components/world-clock/world-clock-app";
import { WorldClockSeoContent } from "@/components/world-clock/world-clock-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "World Clock";
const description =
  "Check the current local time across multiple cities and time zones with a fast, accurate world clock.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/world-clock" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/world-clock",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function WorldClockPage() {
  return (
    <>
      <PageVisitBeacon tool="world-clock" />
      <WorldClockApp />
      <WorldClockSeoContent />
    </>
  );
}
