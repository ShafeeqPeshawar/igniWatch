import type { Metadata } from "next";
import { PageVisitBeacon } from "@/components/analytics/page-visit-beacon";
import { AmbientSoundsApp } from "@/components/ambient/ambient-sounds-app";
import { AmbientSoundsSeoContent } from "@/components/ambient/ambient-sounds-seo-content";
import { siteConfig } from "@/lib/site-config";

const title = "Ambient Sounds";
const description = "Calming Rain, Wind, and Breeze background sounds for focus and break sessions, with volume control and mute.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/ambient-sounds" },
  openGraph: {
    title: `${title} · ${siteConfig.name}`,
    description,
    url: "/ambient-sounds",
  },
  twitter: {
    title: `${title} · ${siteConfig.name}`,
    description,
  },
};

export default function AmbientSoundsPage() {
  return (
    <>
      <PageVisitBeacon tool="ambient-sounds" />
      <AmbientSoundsApp />
      <AmbientSoundsSeoContent />
    </>
  );
}
