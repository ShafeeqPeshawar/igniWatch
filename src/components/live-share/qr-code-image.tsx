"use client";

import { useMemo } from "react";
import { encodeQrText, qrToSvgPath } from "@/lib/qr/qr-code";

const QUIET_ZONE_MODULES = 4;

type QrCodeImageProps = {
  /** The exact text to encode — for live sharing, the same URL Copy link copies. */
  value: string;
  /** Accessible name, e.g. "QR code for the live timer link". */
  label: string;
  className?: string;
};

/**
 * Renders a QR code as one inline SVG, generated entirely in the browser
 * (no network request, no image service — the link never leaves the
 * page). Always black-on-white with the spec's 4-module quiet zone baked
 * into the viewBox, in both themes: many phone scanners can't read
 * inverted (light-on-dark) codes. Colours are SVG presentation
 * attributes, not inline styles, so the production CSP
 * (`style-src 'self'`) is unaffected.
 */
export function QrCodeImage({ value, label, className = "" }: QrCodeImageProps) {
  const { path, dimension } = useMemo(() => {
    const qr = encodeQrText(value, "M");
    return { path: qrToSvgPath(qr, QUIET_ZONE_MODULES), dimension: qr.size + QUIET_ZONE_MODULES * 2 };
  }, [value]);

  return (
    <svg
      viewBox={`0 0 ${dimension} ${dimension}`}
      role="img"
      aria-label={label}
      shapeRendering="crispEdges"
      className={className}
    >
      <rect width={dimension} height={dimension} fill="#ffffff" />
      <path d={path} fill="#000000" />
    </svg>
  );
}
