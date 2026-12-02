import type { MetadataRoute } from "next";
import { siteConfig } from "@/lib/site-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // APIs and the owner pages. Share pages (/live/...) carry their own
      // noindex instead, which crawlers must be allowed to fetch to see.
      // The owner pages also send noindex.
      disallow: ["/api/", "/owner"],
    },
    sitemap: `${siteConfig.url}/sitemap.xml`,
  };
}
