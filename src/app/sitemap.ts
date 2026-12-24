import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/branding";

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return ["", "/login?mode=register", "/login", "/safety", "/privacy", "/terms", "/contact"].map((path) => ({ url: `${APP_URL}${path}`, lastModified }));
}
