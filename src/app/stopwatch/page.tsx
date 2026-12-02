import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { StopwatchApp } from "@/components/stopwatch/stopwatch-app";
import { StopwatchSeoContent } from "@/components/stopwatch/stopwatch-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Online Stopwatch";
const description =
  "A precise, free online stopwatch with lap timing. Start, pause, resume, and track laps instantly — no sign-up required.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/stopwatch" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/stopwatch",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function StopwatchPage() {
  return (
    <>
      <PageVisitBeacon tool="stopwatch" />
      <StopwatchApp />
      <StopwatchSeoContent />
    </>
  );
}
