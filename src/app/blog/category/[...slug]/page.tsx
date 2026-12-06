import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPage, pagesOfType, postsInCategory, pageImage, pageSummary, formatDate } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { PageHero } from "@/components/PageHero";
import { Tiles } from "@/components/Tiles";
import { Cta } from "@/components/Cta";

function resolve(slug: string[]) {
  const p = getPage(`/blog/category/${slug.join("/")}/`);
  return p && p.type === "blog-category" ? p : undefined;
}

// Every valid param is prerendered by generateStaticParams (navigations are static in production) and
// unknown URLs are answered with a real 404 by src/proxy.ts, so the only uncached path through this page
// is the not-found branch; opt out of instant-navigation validation rather than adding a loading shell.
export const instant = false;

export function generateStaticParams() {
  return pagesOfType("blog-category").map((p) => ({ slug: p.path.split("/").filter(Boolean).slice(2) }));
}

export async function generateMetadata({ params }: PageProps<"/blog/category/[...slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = resolve(slug);
  if (!page) return {};
  const name = page.title.replace(/^Category:\s*/i, "");
  return pageMetadata({ ...page, title: name }, { title: `${name} Articles` });
}

export default async function CategoryPage({ params }: PageProps<"/blog/category/[...slug]">) {
  const { slug } = await params;
  const page = resolve(slug);
  if (!page) notFound();
  const name = page.title.replace(/^Category:\s*/i, "");
  const list = postsInCategory(name);
  const cats = pagesOfType("blog-category");
  return (
    <>
      <PageHero
        eyebrow="Category"
        title={name}
        lead={`${list.length} Healthy Living article${list.length === 1 ? "" : "s"} about ${name.toLowerCase()}.`}
        crumbs={[{ name: "Home", href: "/" }, { name: "Healthy Living", href: "/blog/" }, { name }]}
      />
      <nav aria-label="Blog categories" className="container" style={{ paddingTop: 40 }}>
        <ul className="pill-list">
          {cats.map((c) => (
            <li key={c.path}>
              <Link href={c.path} aria-current={c.path === page.path ? "page" : undefined}>
                {c.title.replace(/^Category:\s*/i, "")}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <section className="section--tight container">
        {list.length ? (
          <Tiles items={list.map((p) => ({ href: p.path, title: p.title, meta: formatDate(p.published), text: pageSummary(p, 120), image: pageImage(p), cta: "Read article" }))} />
        ) : (
          <p className="notice">No articles in this category were found in the source sitemap.</p>
        )}
      </section>
      <div className="container" style={{ paddingBottom: 48 }}>
      </div>
      <Cta />
    </>
  );
}
