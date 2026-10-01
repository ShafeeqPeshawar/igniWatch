import type { Metadata } from "next";
import { AlarmsApp } from "@/components/alarms/alarms-app";
import { AlarmsSeoContent } from "@/components/alarms/alarms-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Alarms & Reminders";
const description =
  "Set once, daily, weekday, or custom recurring alarms, plus quick one-time reminders — a fast, distraction-free browser alarm clock and reminder app.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/alarms" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/alarms",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function AlarmsPage() {
  return (
    <>
      <AlarmsApp />
      <AlarmsSeoContent />
    </>
  );
}
