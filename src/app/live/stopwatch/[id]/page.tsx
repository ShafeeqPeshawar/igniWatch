import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LiveCountdownViewer } from "@/components/live-share/live-countdown-viewer";
import { isValidLiveShareId } from "@/lib/live-share/live-countdown";

// Share links are private, per-session capabilities — never indexed, and
// never listed in sitemap.ts. Same read-only viewer as /live/countdown,
// which renders by the shared timer's type.
export const metadata: Metadata = {
  title: "Live stopwatch",
  description: "A read-only, live view of a shared igniWatch stopwatch.",
  robots: { index: false, follow: false },
};

export default async function LiveStopwatchPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isValidLiveShareId(id)) notFound();
  return <LiveCountdownViewer id={id} label="Live stopwatch" />;
}
