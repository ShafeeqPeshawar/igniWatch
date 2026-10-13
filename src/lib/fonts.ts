import { Geist, Geist_Mono } from "next/font/google";

// Phase 9G-A — extracted from layout.tsx unchanged, so global-error.tsx
// (which must render its own <html> and cannot inherit the root layout's
// font setup) can apply the exact same font configuration rather than
// calling the loaders a second time with a configuration that could
// silently drift from this one.
export const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

export const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});
