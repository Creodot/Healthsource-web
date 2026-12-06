import type { Metadata } from "next";
import type { Page } from "./content";
import { pageImage, pageSummary } from "./content";

export const SITE_NAME = "HealthSource Chiropractic";

export function pageMetadata(page: Page, overrides: Partial<Metadata> = {}): Metadata {
  const title = (page.seoTitle || page.title).replace(/\s*[-–|]\s*HealthSource Chiropractic\s*$/i, "");
  const description = page.description || pageSummary(page, 160);
  const img = pageImage(page);
  return {
    title,
    description,
    alternates: { canonical: page.path },
    openGraph: {
      title,
      description,
      url: page.path,
      siteName: SITE_NAME,
      type: page.type === "post" ? "article" : "website",
      ...(img ? { images: [{ url: img.src, width: img.w || undefined, height: img.h || undefined, alt: img.alt }] } : {}),
      ...(page.type === "post" && page.published ? { publishedTime: page.published, modifiedTime: page.modified || undefined } : {}),
    },
    twitter: { card: img ? "summary_large_image" : "summary", title, description },
    ...overrides,
  };
}
