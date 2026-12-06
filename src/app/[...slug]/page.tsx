import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPage, pages, pagesOfType, clinics, clinicsLite, serviceOptions, conditionLabel, type Page } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { GenericPage, SubNav } from "@/components/GenericPage";
import { ClinicFinder } from "@/components/ClinicFinder";
import { Suspense } from "react";

const TYPES = new Set(["page", "legal", "franchise", "franchise-post", "products"]);

function resolve(slug: string[]): Page | undefined {
  const page = getPage(`/${slug.join("/")}/`);
  return page && TYPES.has(page.type) ? page : undefined;
}

// Every valid param is prerendered by generateStaticParams (navigations are static in production) and
// unknown URLs are answered with a real 404 by src/proxy.ts, so the only uncached path through this page
// is the not-found branch; opt out of instant-navigation validation rather than adding a loading shell.
export const instant = false;

export function generateStaticParams() {
  return pages.filter((p) => TYPES.has(p.type)).map((p) => ({ slug: p.path.split("/").filter(Boolean) }));
}

export async function generateMetadata({ params }: PageProps<"/[...slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = resolve(slug);
  return page ? pageMetadata(page) : {};
}

export default async function CatchAll({ params }: PageProps<"/[...slug]">) {
  const { slug } = await params;
  const page = resolve(slug);
  if (!page) notFound();

  if (page.path === "/sitemap/") return <HtmlSitemap page={page} />;

  if (page.path === "/schedule-appointment/") {
    return (
      <GenericPage
        page={page}
        eyebrow="Appointments"
        lead="Choose your HealthSource clinic below, then continue to that clinic’s official online scheduler to pick a time."
        before={
          <section className="section--tight container" aria-label="Choose a clinic to book">
            <Suspense fallback={<p className="muted">Loading clinic finder…</p>}>
              <ClinicFinder clinics={clinicsLite()} services={serviceOptions()} mode="book" headingLevel={2} />
            </Suspense>
          </section>
        }
        showCta={false}
      />
    );
  }

  if (page.type === "products") {
    const cats = pagesOfType("products").map((p) => ({ href: p.path, label: p.path === "/products/" ? "All products" : p.title.replace(/^Product Category:\s*/i, "") }));
    return <GenericPage page={{ ...page, title: page.title.replace(/^Product Category:\s*/i, "") }} eyebrow="Products" before={<SubNav items={cats} current={page.path} label="Product categories" />} />;
  }

  if (page.type === "franchise" || page.type === "franchise-post") {
    const items = pagesOfType("franchise", "franchise-post")
      .filter((p) => p.type === "franchise")
      .map((p) => ({ href: p.path, label: p.path === "/franchise/" ? "Overview" : p.title.length > 34 ? p.title.slice(0, 32) + "…" : p.title }));
    const posts = pagesOfType("franchise-post");
    return (
      <GenericPage
        page={page}
        eyebrow={page.type === "franchise-post" ? "Franchise blog" : "Franchise Opportunities"}
        before={<SubNav items={items} current={page.path} label="Franchise pages" />}
        after={
          page.path === "/franchise/blog/" ? (
            <section className="container section--tight" aria-label="Franchise articles">
              <ul className="pill-list">
                {posts.map((p) => (
                  <li key={p.path}>
                    <Link href={p.path}>{p.title}</Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null
        }
      />
    );
  }

  return <GenericPage page={page} eyebrow={page.eyebrow || (page.type === "legal" ? "Legal" : "HealthSource")} showCta={page.type !== "legal"} />;
}

/** Rebuilds the source's HTML sitemap from the migrated content. */
function HtmlSitemap({ page }: { page: Page }) {
  const groups: { title: string; items: { href: string; label: string }[] }[] = [
    { title: "Main", items: pagesOfType("page", "legal", "service-index", "condition-index", "blog-index", "finder").map((p) => ({ href: p.path === "/service/" ? "/service/" : p.path, label: p.title })) },
    { title: "Services", items: pagesOfType("service").map((p) => ({ href: p.path, label: p.title })) },
    { title: "Pain + Injuries", items: pagesOfType("condition").map((p) => ({ href: p.path, label: conditionLabel(p) })) },
    { title: "Healthy Living blog", items: pagesOfType("post").map((p) => ({ href: p.path, label: p.title })) },
    { title: "Blog categories", items: pagesOfType("blog-category").map((p) => ({ href: p.path, label: p.title.replace(/^Category:\s*/i, "") })) },
    { title: "Products", items: pagesOfType("products").map((p) => ({ href: p.path, label: p.title.replace(/^Product Category:\s*/i, "") })) },
    { title: "Franchise", items: pagesOfType("franchise", "franchise-post").map((p) => ({ href: p.path, label: p.title })) },
    {
      title: `Clinics (${clinics.length})`,
      items: [...clinics].sort((a, b) => a.state.localeCompare(b.state) || a.title.localeCompare(b.title)).map((c) => ({ href: c.path, label: `${c.title}, ${c.state}` })),
    },
  ];
  return (
    <GenericPage
      page={{ ...page, blocks: [] }}
      eyebrow="Sitemap"
      lead="Every page migrated from healthsourcechiro.com, grouped by section."
      showCta={false}
      after={
        <section className="container section--tight">
          <div className="sitemap-cols">
            {groups.map((g) => (
              <section key={g.title} aria-labelledby={`sm-${g.title}`}>
                <h2 id={`sm-${g.title}`} className="t-h5">
                  {g.title}
                </h2>
                <ul>
                  {g.items.map((i) => (
                    <li key={i.href}>
                      <Link href={i.href}>{i.label}</Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </section>
      }
    />
  );
}
