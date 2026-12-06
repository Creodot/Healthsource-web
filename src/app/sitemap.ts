import type { MetadataRoute } from "next";
import { pages } from "@/lib/content";

const BASE = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

export default function sitemap(): MetadataRoute.Sitemap {
  return pages
    .filter((p) => p.type !== "finder" || p.path === "/find-clinic/")
    .map((p) => ({
      url: `${BASE}${p.path}`,
      lastModified: p.modified ? new Date(p.modified) : undefined,
      changeFrequency: p.type === "post" ? "monthly" : "weekly",
      priority: p.path === "/" ? 1 : p.type === "clinic" || p.type === "service" ? 0.8 : 0.6,
    }));
}
