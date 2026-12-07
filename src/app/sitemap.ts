import type { MetadataRoute } from "next";
import { clinicPhoto, clinics, pageImage, pages } from "@/lib/content";
import { absoluteSiteUrl } from "@/lib/site-url";

export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  const clinicsByPath = new Map(clinics.map((clinic) => [clinic.path, clinic]));
  return pages
    .filter((p) => p.type !== "finder" || p.path === "/find-clinic/")
    .map((p) => {
      const clinic = p.type === "clinic" ? clinicsByPath.get(p.path) : undefined;
      const image = clinic ? clinicPhoto(clinic) : pageImage(p);
      return {
        url: absoluteSiteUrl(p.path),
        lastModified: p.modified ? new Date(p.modified) : undefined,
        changeFrequency: p.type === "post" ? "monthly" as const : "weekly" as const,
        priority: p.path === "/" ? 1 : p.type === "clinic" || p.type === "service" ? 0.8 : 0.6,
        images: image ? [absoluteSiteUrl(image.src)] : undefined,
      };
    });
}
