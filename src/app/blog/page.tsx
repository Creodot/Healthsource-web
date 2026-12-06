import type { Metadata } from "next";
import Link from "next/link";
import { getPage, posts, pagesOfType, pageImage, pageSummary, formatDate } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/PageHero";
import { Tiles } from "@/components/Tiles";
import { Pic } from "@/components/Pic";
import { Cta } from "@/components/Cta";

const page = getPage("/blog/")!;
export const metadata: Metadata = pageMetadata({ ...page, title: "Healthy Living" }, { title: "Healthy Living Blog" });

export default function BlogIndex() {
  const all = posts();
  const [featured, ...rest] = all;
  const cats = pagesOfType("blog-category");
  const img = pageImage(featured);
  return (
    <>
      <PageHero
        eyebrow="Blog"
        title="Healthy Living"
        lead="Tips, guides and insights from HealthSource Chiropractic on pain relief, recovery, sleep, nutrition and staying active."
        crumbs={[{ name: "Home", href: "/" }, { name: "Healthy Living" }]}
      />
      <nav aria-label="Blog categories" className="container" style={{ paddingTop: 40 }}>
        <ul className="pill-list">
          {cats.map((c) => (
            <li key={c.path}>
              <Link href={c.path}>{c.title.replace(/^Category:\s*/i, "")}</Link>
            </li>
          ))}
        </ul>
      </nav>
      {featured && (
        <section className="section--tight container split" aria-label="Latest article">
          <div className="split__aside">
            <p className="t-label faint">Latest</p>
            <p className="muted" style={{ marginTop: 12 }}>
              {formatDate(featured.published)}
            </p>
          </div>
          <Link href={featured.path} className="split__main tile" style={{ boxShadow: "none" }}>
            {img && (
              <div className="tile__media" style={{ aspectRatio: "16 / 8" }}>
                <Pic img={img} fill sizes="(max-width: 991px) 100vw, 66vw" alt="" />
              </div>
            )}
            <div className="tile__body" style={{ paddingInline: 0 }}>
              <h2 className="t-h2 balance">{featured.title}</h2>
              <p className="muted" style={{ maxWidth: 640 }}>
                {pageSummary(featured, 220)}
              </p>
              <span className="tile__go">
                Read article <span aria-hidden="true">→</span>
              </span>
            </div>
          </Link>
        </section>
      )}
      <section className="section--tight container" aria-label="All articles">
        <Tiles items={rest.map((p) => ({ href: p.path, title: p.title, meta: formatDate(p.published), text: pageSummary(p, 120), image: pageImage(p), cta: "Read article" }))} />
      </section>
      <div className="container" style={{ paddingBottom: 48 }}>
      </div>
      <Cta />
    </>
  );
}
