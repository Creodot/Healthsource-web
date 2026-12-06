import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPage, pagesOfType, childPages, conditionGroups, conditionLabel, pageImage, pageSummary, type Page } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { GenericPage } from "@/components/GenericPage";
import { Tiles } from "@/components/Tiles";

function resolve(slug?: string[]): Page | undefined {
  const path = `/pain-injuries/${slug && slug.length ? slug.join("/") + "/" : ""}`;
  const p = getPage(path);
  return p && (p.type === "condition" || p.type === "condition-index") ? p : undefined;
}

// Every valid param is prerendered by generateStaticParams (navigations are static in production) and
// unknown URLs are answered with a real 404 by src/proxy.ts, so the only uncached path through this page
// is the not-found branch; opt out of instant-navigation validation rather than adding a loading shell.
export const instant = false;

export function generateStaticParams() {
  return pagesOfType("condition-index", "condition").map((p) => ({ slug: p.path.split("/").filter(Boolean).slice(1) }));
}

export async function generateMetadata({ params }: PageProps<"/pain-injuries/[[...slug]]">): Promise<Metadata> {
  const { slug } = await params;
  const page = resolve(slug);
  return page ? pageMetadata(page) : {};
}

export default async function PainPage({ params }: PageProps<"/pain-injuries/[[...slug]]">) {
  const { slug } = await params;
  const page = resolve(slug);
  if (!page) notFound();

  const children = childPages(page.path);
  const isIndex = page.type === "condition-index";
  const groups = conditionGroups();
  // conditions published directly under /pain-injuries/ (not inside a category on the source)
  const loose = isIndex ? children.filter((c) => !groups.some((g) => g.href === c.path)) : [];

  const listing = isIndex ? (
    <section className="section--tight container" aria-label="Conditions we treat">
      {groups.map((g) => (
        <div key={g.href} className="split" style={{ paddingBlock: 40, borderTop: "1px solid var(--dark-8)" }}>
          <div className="split__aside">
            <Link href={g.href} className="t-h4">
              {g.label}
            </Link>
            <p className="muted t-b3" style={{ marginTop: 12, maxWidth: 280 }}>
              {pageSummary(g.page, 140)}
            </p>
          </div>
          <div className="split__main">
            <Tiles items={g.items.map((i) => ({ href: i.href, title: i.label, image: pageImage(getPage(i.href)), text: pageSummary(getPage(i.href), 110) }))} />
          </div>
        </div>
      ))}
      {loose.length > 0 && (
        <div className="split" style={{ paddingBlock: 40, borderTop: "1px solid var(--dark-8)" }}>
          <div className="split__aside">
            <p className="t-h4">More conditions</p>
          </div>
          <div className="split__main">
            <Tiles items={loose.map((c) => ({ href: c.path, title: conditionLabel(c), image: pageImage(c), text: pageSummary(c, 110) }))} />
          </div>
        </div>
      )}
    </section>
  ) : children.length > 0 ? (
    <section className="section--tight container" aria-labelledby="sub-title">
      <div className="section-body">
        <p className="t-label faint section-eyebrow">In this category</p>
        <h2 id="sub-title" className="t-h3" style={{ marginBottom: 32 }}>
          {conditionLabel(page)} we treat
        </h2>
        <Tiles items={children.map((c) => ({ href: c.path, title: conditionLabel(c), image: pageImage(c), text: pageSummary(c, 110) }))} />
      </div>
    </section>
  ) : null;

  return (
    <GenericPage
      page={page}
      eyebrow="Pain + Injuries"
      before={isIndex ? listing : null}
      after={isIndex ? null : listing}
      heroActions={
        <Link href="/find-clinic/" className="btn btn--white btn--lg">
          Find a Clinic
        </Link>
      }
    />
  );
}
