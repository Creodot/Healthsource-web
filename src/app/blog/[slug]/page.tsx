import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPage, pagesOfType, posts, pageImage, pageSummary, formatDate, postsInCategory, heroImageFor, type Page } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/PageHero";
import { BlockList } from "@/components/Blocks";
import { Tiles } from "@/components/Tiles";
import { Cta } from "@/components/Cta";
import { absoluteSiteUrl } from "@/lib/site-url";

function resolve(slug: string): Page | undefined {
  const p = getPage(`/blog/${slug}/`);
  return p && (p.type === "post" || p.type === "blog-categories") ? p : undefined;
}

// Every valid slug is generated at build time; static hosts serve their 404 page for unknown slugs.
export const dynamicParams = false;

export function generateStaticParams() {
  return pagesOfType("post", "blog-categories").map((p) => ({ slug: p.path.split("/").filter(Boolean)[1] }));
}

export async function generateMetadata({ params }: PageProps<"/blog/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = resolve(slug);
  return page ? pageMetadata(page) : {};
}

export default async function BlogSlug({ params }: PageProps<"/blog/[slug]">) {
  const { slug } = await params;
  const page = resolve(slug);
  if (!page) notFound();
  if (page.type === "blog-categories") return <Categories />;

  // the source repeats the section name ("Healthy Living") and a dek as the first blocks
  const blocks = [...page.blocks];
  if (blocks[0]?.t === "h" && /^healthy living$/i.test(blocks[0].text)) blocks.shift();
  let dek: string | null = null;
  if (blocks[0]?.t === "h" && blocks[0].level >= 3) dek = (blocks.shift() as { text: string }).text;
  const hero = heroImageFor(page);
  // don't repeat the hero image as the first figure
  if (blocks[0]?.t === "img" && hero && blocks[0].src === hero.src) blocks.shift();

  const related = posts()
    .filter((p) => p.path !== page.path && p.sections.some((s) => page.sections.includes(s)))
    .slice(0, 3);
  const cats = pagesOfType("blog-category");
  const catHref = (name: string) => cats.find((c) => c.title.replace(/^Category:\s*/i, "").toLowerCase() === name.toLowerCase())?.path;

  const ld = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": `${absoluteSiteUrl(page.path)}#article`,
    headline: page.title,
    description: page.description || pageSummary(page, 180),
    datePublished: page.published || undefined,
    dateModified: page.modified || undefined,
    image: pageImage(page) ? absoluteSiteUrl(pageImage(page)!.src) : undefined,
    author: page.author ? { "@type": "Person", name: page.author } : undefined,
    publisher: {
      "@type": "Organization",
      name: "HealthSource Chiropractic",
      url: absoluteSiteUrl("/"),
      logo: { "@type": "ImageObject", url: absoluteSiteUrl("/brand/HealthSource-Logo-full.svg") },
    },
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteSiteUrl(page.path) },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <PageHero
        eyebrow="Healthy Living"
        title={page.title}
        lead={dek || page.subtitle}
        image={hero}
        crumbs={[
          { name: "Home", href: "/" },
          { name: "Healthy Living", href: "/blog/" },
          { name: page.title.length > 40 ? page.title.slice(0, 38) + "…" : page.title },
        ]}
      />
      <article className="container section--tight split">
        <aside className="split__aside">
          <div className="content-section__aside-inner" style={{ gap: 20 }}>
            <div>
              <p className="t-label faint">Published</p>
              <p style={{ marginTop: 6 }}>
                <time dateTime={page.published || undefined}>{formatDate(page.published)}</time>
              </p>
            </div>
            {page.modified && page.modified !== page.published && (
              <div>
                <p className="t-label faint">Updated</p>
                <p style={{ marginTop: 6 }}>
                  <time dateTime={page.modified}>{formatDate(page.modified)}</time>
                </p>
              </div>
            )}
            {page.author && (
              <div>
                <p className="t-label faint">Author</p>
                <p style={{ marginTop: 6 }}>{page.author}</p>
              </div>
            )}
            {page.sections.length > 0 && (
              <div>
                <p className="t-label faint" style={{ marginBottom: 10 }}>
                  Categories
                </p>
                <ul className="pill-list">
                  {page.sections.map((s) => (
                    <li key={s}>{catHref(s) ? <Link href={catHref(s)!}>{s}</Link> : <span>{s}</span>}</li>
                  ))}
                </ul>
              </div>
            )}
            <Link href="/blog/" className="arrow-link">
              <span className="arrow-link__icon" aria-hidden="true"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M13 8H3M7 4 3 8l4 4" /></svg></span> <span className="arrow-link__text">All articles</span>
            </Link>
          </div>
        </aside>
        <div className="split__main prose">
          <BlockList blocks={blocks} />
          <div style={{ marginTop: 48 }}>
          </div>
        </div>
      </article>
      {related.length > 0 && (
        <section className="section--tight container" aria-labelledby="more-title" style={{ borderTop: "1px solid var(--dark-8)" }}>
          <div className="section-body">
            <p className="t-label faint section-eyebrow">Keep reading</p>
            <h2 id="more-title" className="t-h3" style={{ marginBottom: 32 }}>
              Related articles
            </h2>
            <Tiles items={related.map((p) => ({ href: p.path, title: p.title, meta: formatDate(p.published), image: pageImage(p), text: pageSummary(p, 110), cta: "Read article" }))} />
          </div>
        </section>
      )}
      <Cta />
    </>
  );
}

function Categories() {
  const cats = pagesOfType("blog-category");
  return (
    <>
      <PageHero eyebrow="Blog" title="Blog Categories" lead="Browse Healthy Living articles by topic." crumbs={[{ name: "Home", href: "/" }, { name: "Healthy Living", href: "/blog/" }, { name: "Categories" }]} />
      <section className="section--tight container">
        <Tiles
          items={cats.map((c) => {
            const name = c.title.replace(/^Category:\s*/i, "");
            const n = postsInCategory(name).length;
            return { href: c.path, title: name, meta: `${n} article${n === 1 ? "" : "s"}`, image: pageImage(postsInCategory(name)[0]), cta: "Browse" };
          })}
        />
      </section>
      <div className="container" style={{ paddingBottom: 48 }}>
      </div>
    </>
  );
}
