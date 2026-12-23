import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/branding";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/login", "/safety", "/privacy", "/terms"].map((path) => ({ url: `${APP_URL}${path}` }));
}
