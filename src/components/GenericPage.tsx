import Link from "next/link";
import { getPage, slugParts, pageSummary, heroImageFor, faqFrom, type Page } from "@/lib/content";
import { absoluteSiteUrl } from "@/lib/site-url";
import { PageHero } from "./PageHero";
import { ContentSections } from "./Blocks";
import { Cta } from "./Cta";

export function crumbsFor(page: Page) {
  const parts = slugParts(page.path);
  const crumbs: { name: string; href: string | null }[] = [{ name: "Home", href: "/" }];
  let acc = "/";
  parts.forEach((part, i) => {
    acc += part + "/";
    const p = getPage(acc);
    if (i === parts.length - 1) crumbs.push({ name: page.title, href: null });
    else if (p) crumbs.push({ name: shortTitle(p), href: p.path });
  });
  return crumbs;
}

/** Breadcrumb trail (search-result breadcrumbs only; the site shows no visible breadcrumbs) + FAQ answers. */
function structuredData(page: Page) {
  const data: object[] = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: crumbsFor(page).map((c, i) => ({
        "@type": "ListItem",
        position: i + 1,
        name: c.name,
        item: absoluteSiteUrl(c.href ?? page.path),
      })),
    },
  ];
  const faq = faqFrom(page).filter((f) => f.q.trim() && f.a.trim());
  if (faq.length > 0)
    data.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  return data;
}

function shortTitle(p: Page) {
  if (p.path === "/blog/") return "Healthy Living";
  if (p.path === "/franchise/") return "Franchise";
  if (p.path === "/pain-injuries/") return "Pain + Injuries";
  if (p.path === "/service/") return "Services";
  return p.title.length > 32 ? p.title.slice(0, 30) + "…" : p.title;
}

export function GenericPage({
  page,
  eyebrow,
  lead,
  heroActions,
  before,
  after,
  showCta = true,
  introLabel,
  cards,
}: {
  page: Page;
  eyebrow?: string | null;
  lead?: string | null;
  heroActions?: React.ReactNode;
  before?: React.ReactNode;
  after?: React.ReactNode;
  showCta?: boolean;
  introLabel?: string;
  /** render illustrated benefit runs (image → heading → text) as a card grid */
  cards?: boolean;
}) {
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData(page)).replace(/</g, "\\u003c") }} />
      <PageHero
        eyebrow={eyebrow ?? page.eyebrow}
        title={page.title}
        lead={lead ?? page.subtitle ?? pageSummary(page, 220)}
        image={heroImageFor(page)}
        crumbs={crumbsFor(page)}
      >
        {heroActions}
      </PageHero>
      {page.hadForm && page.path !== "/schedule-appointment/" && (
        <div className="container" style={{ paddingTop: 40 }}>
          <p className="notice">
            This page includes a form on the official HealthSource website. To submit it, please use the{" "}
            <a href={page.url} target="_blank" rel="noopener noreferrer" style={{ textDecoration: "underline" }}>
              original page on healthsourcechiro.com
            </a>
            .
          </p>
        </div>
      )}
      {before}
      {page.blocks.length > 0 && (
        <div style={{ paddingBlock: "24px 40px" }}>
          <ContentSections blocks={page.blocks} introLabel={introLabel} cards={cards} />
        </div>
      )}
      {after}
      <div className="container" style={{ paddingBottom: 48 }}>
      </div>
      {showCta && <Cta />}
    </>
  );
}

export function SubNav({ items, current, label }: { items: { href: string; label: string }[]; current: string; label: string }) {
  return (
    <nav aria-label={label} className="container" style={{ paddingTop: 40 }}>
      <ul className="pill-list">
        {items.map((i) => (
          <li key={i.href}>
            <Link href={i.href} aria-current={i.href === current ? "page" : undefined}>
              {i.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
