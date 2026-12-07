import type { Metadata } from "next";
import type { Page } from "./content";
import { pageImage, pageSummary, truncate } from "./content";
import { absoluteSiteUrl, assetPath } from "./site-url";

export const SITE_NAME = "HealthSource Chiropractic";
export const DEFAULT_SOCIAL_IMAGE = "/og/healthsource-home.jpg";

function fallbackDescription(page: Page): string {
  if (page.type === "blog-category" || page.type === "blog-categories") {
    const category = page.title.replace(/^Category:\s*/i, "");
    return `Explore HealthSource Chiropractic articles about ${category}. Browse related stories and resources from HealthSource Chiropractic.`;
  }
  if (page.type === "condition-index") return "Explore information about common pain conditions and injuries, and learn about the chiropractic services HealthSource offers.";
  if (page.type === "finder") return "Find a HealthSource Chiropractic clinic by city, state, or ZIP code and see local clinic information.";
  if (page.type === "products") return `Explore ${page.title.replace(/^Product Category:\s*/i, "")} from HealthSource Chiropractic.`;
  return `Learn more about ${page.title} from HealthSource Chiropractic and explore related care, services, and resources.`;
}

export function pageMetadata(page: Page, overrides: Partial<Metadata> = {}): Metadata {
  const title = (page.seoTitle || page.title).replace(/\s*[-–|]\s*HealthSource Chiropractic\s*$/i, "");
  const resolvedTitle = truncate(typeof overrides.title === "string" ? overrides.title : title, 54);
  const socialTitle = /healthsource/i.test(resolvedTitle) ? resolvedTitle : `${resolvedTitle} | HealthSource`;
  const description = typeof overrides.description === "string"
    ? truncate(overrides.description, 160)
    : truncate(page.description || pageSummary(page, 180) || fallbackDescription(page), 160);
  const img = pageImage(page);
  const socialImage = img || { src: DEFAULT_SOCIAL_IMAGE, w: 1200, h: 630, alt: "HealthSource Chiropractic team member welcoming a patient" };
  return {
    title: resolvedTitle,
    description,
    alternates: { canonical: assetPath(page.path) },
    openGraph: {
      title: socialTitle,
      description,
      url: absoluteSiteUrl(page.path),
      siteName: SITE_NAME,
      type: page.type === "post" ? "article" : "website",
      images: [{ url: assetPath(socialImage.src), width: socialImage.w, height: socialImage.h, alt: socialImage.alt }],
      ...(page.type === "post" && page.published ? { publishedTime: page.published, modifiedTime: page.modified || undefined } : {}),
    },
    twitter: { card: "summary_large_image", title: socialTitle, description, images: [{ url: assetPath(socialImage.src), alt: socialImage.alt }] },
    ...overrides,
  };
}
