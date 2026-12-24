import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/branding";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/dashboard", "/bureau", "/admin", "/reset-password", "/forgot-password", "/offline"] },
    sitemap: `${APP_URL}/sitemap.xml`,
  };
}
