import type { MetadataRoute } from "next";

const SITE_URL = process.env.AUTH_URL || "https://citeflow-ai.vercel.app";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/api/", "/share/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
