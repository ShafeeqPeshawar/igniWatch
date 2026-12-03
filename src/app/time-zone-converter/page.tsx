import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { ConverterApp } from "@/components/converter/converter-app";
import { ConverterSeoContent } from "@/components/converter/converter-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Time Zone Converter";
const description = "Convert a date and time between cities and time zones with automatic daylight-saving-time handling.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/time-zone-converter" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/time-zone-converter",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function TimeZoneConverterPage() {
  return (
    <>
      <PageVisitBeacon tool="time-zone-converter" />
      <ConverterApp />
      <ConverterSeoContent />
    </>
  );
}
