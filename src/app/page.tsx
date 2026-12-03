import type { Metadata } from "next";
import { Hero } from "@/components/home/hero";
import { FeaturePreview } from "@/components/home/feature-preview";
import { siteConfig } from "@/lib/site-config";

// The homepage names the seven live tools in its title/description; the
// layout's defaults ("igniWatch" + the site tagline) stay the fallback for
// any page without its own.
const title = `${siteConfig.name} · Online Stopwatch, Countdown Timer & World Clock`;
const description =
  "Free online stopwatch, countdown timer, Pomodoro timer, world clock, time zone converter, alarms and ambient sounds. Works in your browser, no sign-up.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/" },
  twitter: { title, description },
};

export default function Home() {
  return (
    <>
      <Hero />
      <FeaturePreview />
    </>
  );
}
