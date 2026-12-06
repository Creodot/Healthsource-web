import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getPage, pagesOfType, posts, pageImage } from "@/lib/content";
import { pageMetadata } from "@/lib/seo";
import { GenericPage } from "@/components/GenericPage";
import { Tiles } from "@/components/Tiles";
import { linkedPosts } from "@/components/Blocks";

// Every valid param is prerendered by generateStaticParams (navigations are static in production) and
// unknown URLs are answered with a real 404 by src/proxy.ts, so the only uncached path through this page
// is the not-found branch; opt out of instant-navigation validation rather than adding a loading shell.
export const instant = false;

export function generateStaticParams() {
  return pagesOfType("service").map((p) => ({ slug: p.path.split("/").filter(Boolean)[1] }));
}

export async function generateMetadata({ params }: PageProps<"/service/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const page = getPage(`/service/${slug}/`);
  return page && page.type === "service" ? pageMetadata(page) : {};
}

export default async function ServicePage({ params }: PageProps<"/service/[slug]">) {
  const { slug } = await params;
  const page = getPage(`/service/${slug}/`);
  if (!page || page.type !== "service") notFound();
  const keyword = page.title.split(/[\s+®]/)[0].toLowerCase();
  // articles the page content already links (rendered inline as tiles) are not repeated below
  const inline = linkedPosts(page.blocks);
  const related = posts()
    .filter((p) => !inline.has(p.path))
    .filter((p) => p.title.toLowerCase().includes(keyword) || p.keywords.some((k) => k.toLowerCase().includes(keyword)))
    .slice(0, 3);
  return (
    <GenericPage
      page={page}
      cards
      eyebrow="Our Services"
      heroActions={
        <>
          <Link href="/find-clinic/" className="btn btn--white btn--lg">
            Find a Clinic
          </Link>
          <Link href="/service/" className="btn btn--glass btn--lg">
            All Services
          </Link>
        </>
      }
      after={
        related.length > 0 ? (
          <section className="section--tight container" aria-labelledby="related-title">
            <div className="section-body">
              <p className="t-label faint section-eyebrow">Healthy Living</p>
              <h2 id="related-title" className="t-h3" style={{ marginBottom: 32 }}>
                Related articles
              </h2>
              <Tiles items={related.map((p) => ({ href: p.path, title: p.title, image: pageImage(p), cta: "Read article" }))} />
            </div>
          </section>
        ) : null
      }
    />
  );
}
