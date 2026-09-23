import type { Metadata } from "next";
import { AlarmsApp } from "@/components/alarms/alarms-app";
import { AlarmsSeoContent } from "@/components/alarms/alarms-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Alarms";
const description = "Set once, daily, weekday, or custom recurring alarms — a fast, distraction-free browser alarm clock.";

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
