import type { MetadataRoute } from "next";
import { pages } from "@/lib/content";
import { absoluteSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return pages
    .filter((p) => p.type !== "finder" || p.path === "/find-clinic/")
    .map((p) => ({
      url: absoluteSiteUrl(p.path),
      lastModified: p.modified ? new Date(p.modified) : undefined,
      changeFrequency: p.type === "post" ? "monthly" : "weekly",
      priority: p.path === "/" ? 1 : p.type === "clinic" || p.type === "service" ? 0.8 : 0.6,
    }));
}
