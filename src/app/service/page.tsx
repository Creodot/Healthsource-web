import type { Metadata } from "next";
import { getPage, pagesOfType, primaryServices, pageImage, pageSummary } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/PageHero";
import { Tiles } from "@/components/Tiles";
import { Cta } from "@/components/Cta";

const serviceIndexPage = getPage("/service/")!;

export const metadata: Metadata = pageMetadata(serviceIndexPage, {
  title: "Chiropractic Services",
  description: "Explore chiropractic care, Progressive Rehab® + Functional Exercise, Laser Therapy, Spinal Decompression and more services at HealthSource clinics.",
});

export default function ServicesIndex() {
  const primary = primaryServices();
  const primaryPaths = new Set(primary.map((p) => p.href));
  const all = pagesOfType("service");
  const additional = all.filter((p) => !primaryPaths.has(p.path)).sort((a, b) => a.title.localeCompare(b.title));
  const tile = (p: (typeof all)[number], label?: string) => ({
    href: p.path,
    title: label || p.title,
    text: p.subtitle || pageSummary(p, 120),
    image: pageImage(p),
  });
  return (
    <>
      <PageHero
        eyebrow="Our Services"
        title="Pain Relief With State-Of-The-Art Care"
        lead="At our chiropractic clinics, we offer a variety of services utilizing the latest advancements in technology to facilitate healing, restore your health, and achieve your wellness goals."
        crumbs={[{ name: "Home", href: "/" }, { name: "Services" }]}
      />
      <section className="section--tight container" aria-labelledby="primary-title">
        <div className="section-body">
          <p className="t-label faint section-eyebrow">{primary.filter((p) => p.page).length} core services</p>
          <h2 id="primary-title" className="t-h3" style={{ marginBottom: 32 }}>
            Primary Services
          </h2>
          <Tiles eagerFirst items={primary.filter((p) => p.page).map((p) => tile(p.page!, p.label))} />
        </div>
      </section>
      <section className="section--tight container" aria-labelledby="add-title">
        <div className="section-body">
          <p className="t-label faint section-eyebrow">{additional.length} additional services</p>
          <h2 id="add-title" className="t-h3" style={{ marginBottom: 12 }}>
            Services That Go Beyond
          </h2>
          <p className="muted" style={{ marginBottom: 32, maxWidth: 560 }}>
            Services offered may vary by clinic location. Find a HealthSource clinic near you to view a complete list of available services.
          </p>
          <Tiles items={additional.map((p) => tile(p))} />
        </div>
      </section>
      <Cta />
    </>
  );
}
