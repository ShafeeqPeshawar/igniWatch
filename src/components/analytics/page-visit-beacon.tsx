"use client";

import { useEffect, useRef } from "react";
import type { AnalyticsTool } from "@/lib/analytics/analytics-model";
import { sendAnalyticsEvent } from "@/lib/analytics/send-analytics-event";

/**
 * Counts one page visit for a tool page: once per mount, so a full load or
 * a client-side navigation to the page counts once. The ref keeps React
 * Strict Mode's development double-invoke of effects from counting twice.
 * Renders nothing.
 */
export function PageVisitBeacon({ tool }: { tool: AnalyticsTool }) {
  const sent = useRef(false);
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    sendAnalyticsEvent({ tool, kind: "visit" });
  }, [tool]);
  return null;
}
