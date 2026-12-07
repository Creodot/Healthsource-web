import Link from "next/link";
import { designWidth, getPage, pageImage, stripHtml, truncate, type Block, type Img } from "@/lib/content";
import { Pic } from "./Pic";
import { FaqItem } from "./Faq";
import { Tiles } from "./Tiles";
import { prefixInternalHtmlUrls } from "@/lib/site-url";

const isIcon = (i: Img) => i.src.endsWith(".svg") || (designWidth(i) > 0 && designWidth(i) <= 160);
/** Logos, product shots and small graphics should never be cropped. */
const isContain = (i: Img) => isIcon(i) || designWidth(i) < 400 || /logo|bottle|supplement|product|card mockup|on white/i.test(i.alt);

function Figure({ img }: { img: Img }) {
  if (!img.src.startsWith("/")) return null;
  if (isIcon(img))
    return (
      <figure className="icon">
        <Pic img={img} sizes="56px" />
      </figure>
    );
  return (
    <figure className={isContain(img) ? "contain" : undefined}>
      <Pic img={img} sizes="(max-width: 991px) 100vw, 820px" />
    </figure>
  );
}

function Gallery({ items }: { items: Img[] }) {
  const local = items.filter((i) => i.src.startsWith("/"));
  if (!local.length) return null;
  const icons = local.every(isIcon);
  return (
    <div className={`gallery${icons ? " gallery--icons" : " wide"}`}>
      {local.map((img) => (
        <figure key={img.src} className={isContain(img) ? "contain" : undefined}>
          <Pic img={img} fill sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 34vw" />
        </figure>
      ))}
    </div>
  );
}

function CtaLink({ label, href }: { label: string; href: string }) {
  const ext = /^https?:/.test(href);
  if (ext)
    return (
      <a className="btn btn--sm" href={href} target="_blank" rel="noopener noreferrer">
        {label} <span aria-hidden="true">↗</span>
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    );
  if (href.startsWith("/"))
    return (
      <Link className="btn btn--sm" href={href}>
        {label}
      </Link>
    );
  return (
    <a className="btn btn--sm" href={href}>
      {label}
    </a>
  );
}

/* ------------------------------------------------------------------ grouped patterns
   The source pages encode a few repeating structures as flat block runs. They are detected strictly
   (exact block order) and rendered as one cohesive unit; anything that does not match stays plain prose. */

type H = Extract<Block, { t: "h" }>;
type ListB = Extract<Block, { t: "list" }>;
type ImgB = Extract<Block, { t: "img" }>;
type Product = { img: ImgB; name: string; label: string | null; desc: string[]; benefitsTitle: string; benefits: string[] };

const isProductShot = (b: Block | undefined): b is ImgB =>
  !!b && b.t === "img" && b.src.startsWith("/") && !isIcon(b) && (isContain(b) || /supplement|bottle|product/i.test(b.alt));

/** img(product) → h3 name → [label "In-clinic only"] → p… → h3 "Benefits of …" → list */
function readProduct(blocks: Block[], i: number): { product: Product; end: number } | null {
  const img = blocks[i];
  const name = blocks[i + 1];
  if (!isProductShot(img) || name?.t !== "h" || name.level !== 3) return null;
  let j = i + 2;
  let label: string | null = null;
  if (blocks[j]?.t === "label") label = (blocks[j++] as Extract<Block, { t: "label" }>).text;
  const desc: string[] = [];
  while (blocks[j]?.t === "p") desc.push((blocks[j++] as Extract<Block, { t: "p" }>).html);
  const bt = blocks[j];
  const list = blocks[j + 1];
  if (bt?.t !== "h" || !/^benefits/i.test(bt.text) || list?.t !== "list") return null;
  return { product: { img, name: name.text, label, desc, benefitsTitle: bt.text, benefits: (list as ListB).items }, end: j + 1 };
}

function Products({ items }: { items: Product[] }) {
  return (
    <div className="products wide">
      {items.map((p) => (
        <article key={p.name} className="product">
          <div className="product__media">
            <Pic img={p.img} fill sizes="(max-width: 767px) 92vw, 380px" />
          </div>
          <div className="product__body">
            {p.label && <p className="product__badge">{p.label}</p>}
            <h3 className="product__name">{p.name}</h3>
            {p.desc.map((d, k) => (
              <p key={k} className="product__desc" dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(d) }} />
            ))}
            <h4 className="product__benefits-title">{p.benefitsTitle}</h4>
            <ul className="product__benefits">
              {p.benefits.map((b, k) => (
                <li key={k} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(b) }} />
              ))}
            </ul>
          </div>
        </article>
      ))}
    </div>
  );
}

type Card = { img: ImgB; title: string; level: number; paras: string[] };
/** img(photo) → h3/h4 → p… (used for illustrated benefit lists on service pages) */
function readCard(blocks: Block[], i: number): { card: Card; end: number } | null {
  const img = blocks[i];
  const h = blocks[i + 1];
  if (img?.t !== "img" || !img.src.startsWith("/") || isContain(img) || h?.t !== "h" || h.level < 3 || blocks[i + 2]?.t !== "p") return null;
  let j = i + 2;
  const paras: string[] = [];
  while (blocks[j]?.t === "p") paras.push((blocks[j++] as Extract<Block, { t: "p" }>).html);
  return { card: { img, title: (h as H).text, level: (h as H).level, paras }, end: j - 1 };
}

function MediaCards({ items }: { items: Card[] }) {
  return (
    <div className="media-cards wide">
      {items.map((c) => {
        const Tag = c.level >= 4 ? "h4" : "h3";
        return (
          <article key={c.title} className="media-card">
            <div className="media-card__img">
              <Pic img={c.img} fill sizes="(max-width: 767px) 100vw, (max-width: 1199px) 50vw, 33vw" />
            </div>
            <Tag className="media-card__title">{c.title}</Tag>
            {c.paras.map((p, k) => (
              <p key={k} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(p) }} />
            ))}
          </article>
        );
      })}
    </div>
  );
}

const RELATED = /^<a href="(\/blog\/[^"]+)">\s*<\/a>\s*<a href="[^"]+">([^<]+)<\/a>([\s\S]*)$/;
/** list of "<a/> <a>Title</a> excerpt…" blog teasers, optionally followed by a gallery of their images */
function readRelated(blocks: Block[], i: number) {
  const b = blocks[i];
  if (b?.t !== "list" || !b.items.length || !b.items.every((x) => RELATED.test(x))) return null;
  const gal = blocks[i + 1];
  const imgs = gal?.t === "gallery" && gal.items.length === b.items.length ? gal.items : null;
  const items = b.items.map((x, k) => {
    const [, href, title, rest] = x.match(RELATED)!;
    const text = truncate(stripHtml(rest).replace(/Read More\s*»?/i, "").replace(/\b(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}\b/, "").trim(), 120);
    const own = getPage(href);
    return { href, title, text, image: imgs?.[k] ?? pageImage(own), cta: "Read article" };
  });
  return { items, end: imgs ? i + 1 : i };
}

/** Links to blog articles already shown inside page content (so page-level "related" lists can skip them). */
export function linkedPosts(blocks: Block[]) {
  const out = new Set<string>();
  for (const b of blocks)
    if (b.t === "list") for (const x of b.items) for (const m of x.matchAll(/href="(\/blog\/[^"#?]+)"/g)) out.add(m[1]);
  return out;
}

/** Renders a flat run of blocks as prose. */
export function BlockList({ blocks, headingOffset = 0, cards = false }: { blocks: Block[]; headingOffset?: number; cards?: boolean }) {
  const out: React.ReactNode[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const key = `${b.t}-${i}`;
    // grouped patterns first
    const prod = readProduct(blocks, i);
    if (prod) {
      const items = [prod.product];
      let end = prod.end;
      for (let nx = readProduct(blocks, end + 1); nx; nx = readProduct(blocks, end + 1)) {
        items.push(nx.product);
        end = nx.end;
      }
      out.push(<Products key={key} items={items} />);
      i = end;
      continue;
    }
    if (cards) {
      const first = readCard(blocks, i);
      const second = first && readCard(blocks, first.end + 1);
      if (first && second) {
        const items = [first.card];
        let end = first.end;
        for (let nx = readCard(blocks, end + 1); nx; nx = readCard(blocks, end + 1)) {
          items.push(nx.card);
          end = nx.end;
        }
        out.push(<MediaCards key={key} items={items} />);
        i = end;
        continue;
      }
    }
    const rel = readRelated(blocks, i);
    if (rel) {
      out.push(
        <div key={key} className="related-inline wide">
          <p className="t-label faint">From the Healthy Living blog</p>
          <Tiles items={rel.items} />
        </div>,
      );
      i = rel.end;
      continue;
    }
    // a short label-like paragraph right before a list titles it ("Conditions That Benefit from")
    if (b.t === "p" && blocks[i + 1]?.t === "list" && stripHtml(b.html).length < 60 && !/[.!?:]$/.test(stripHtml(b.html).trim())) {
      out.push(<p key={key} className="list-title" dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(b.html) }} />);
      continue;
    }
    // consecutive lists read as one multi-column list
    if (b.t === "list" && blocks[i + 1]?.t === "list" && !readRelated(blocks, i + 1)) {
      const lists = [b];
      while (blocks[i + 1]?.t === "list" && !readRelated(blocks, i + 1)) lists.push(blocks[++i] as ListB);
      out.push(
        <div key={key} className="list-cols">
          {lists.map((l, k) => {
            const Tag = l.ordered ? "ol" : "ul";
            return (
              <Tag key={k}>
                {l.items.map((it, j) => (
                  <li key={j} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(it) }} />
                ))}
              </Tag>
            );
          })}
        </div>,
      );
      continue;
    }
    switch (b.t) {
      case "h": {
        const lvl = Math.min(4, b.level + headingOffset);
        const Tag = `h${lvl}` as "h2" | "h3" | "h4";
        out.push(<Tag key={key}>{b.text}</Tag>);
        break;
      }
      case "p":
        out.push(<p key={key} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(b.html) }} />);
        break;
      case "label":
        out.push(
          <p key={key} className="label-block">
            {b.text}
          </p>,
        );
        break;
      case "list": {
        const Tag = b.ordered ? "ol" : "ul";
        out.push(
          <Tag key={key}>
            {b.items.map((it, j) => (
              <li key={j} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(it) }} />
            ))}
          </Tag>,
        );
        break;
      }
      case "img":
        out.push(<Figure key={key} img={b} />);
        break;
      case "gallery":
        out.push(<Gallery key={key} items={b.items} />);
        break;
      case "faq":
        out.push(
          <div key={key} className="faq-inline">
            {b.items.map((f) => (
              <FaqItem key={f.q} q={f.q} a={f.a} />
            ))}
          </div>,
        );
        break;
      case "quotes":
        out.push(
          <div key={key} className="quotes wide">
            {b.items.map((q, j) => (
              <blockquote key={j} className="quote">
                <p>&ldquo;{q.text}&rdquo;</p>
                {q.cite && <cite>— {q.cite}</cite>}
              </blockquote>
            ))}
          </div>,
        );
        break;
      case "cta": {
        // gather consecutive CTAs into one row
        const row = [b];
        while (blocks[i + 1]?.t === "cta") row.push(blocks[++i] as typeof b);
        out.push(
          <div key={key} className="cta-row">
            {row.map((c) => (
              <CtaLink key={c.label + c.href} label={c.label} href={c.href} />
            ))}
          </div>,
        );
        break;
      }
      case "video":
        out.push(
          <a key={key} className="video-link" href={`https://www.youtube.com/watch?v=${b.id}`} target="_blank" rel="noopener noreferrer">
            <span className="video-link__play" aria-hidden="true">
              ▶
            </span>
            <span>
              <span className="t-label faint">Video · YouTube</span>
              <span className="video-link__title">{b.title}</span>
            </span>
            <span className="sr-only">(opens YouTube in a new tab)</span>
          </a>,
        );
        break;
      case "table":
        out.push(
          <div key={key} className="table-wrap">
            <table>
              <tbody>
                {b.rows.map((r, j) => (
                  <tr key={j}>
                    {r.map((c, k) => (
                      <td key={k} dangerouslySetInnerHTML={{ __html: prefixInternalHtmlUrls(c) }} />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>,
        );
        break;
    }
  }
  return <>{out}</>;
}

/** Split blocks into sections at every h2. */
export function toSections(blocks: Block[]) {
  const sections: { heading: string | null; blocks: Block[] }[] = [];
  let cur: { heading: string | null; blocks: Block[] } = { heading: null, blocks: [] };
  for (const b of blocks) {
    if (b.t === "h" && b.level === 2) {
      if (cur.heading || cur.blocks.length) sections.push(cur);
      cur = { heading: b.text, blocks: [] };
    } else cur.blocks.push(b);
  }
  if (cur.heading || cur.blocks.length) sections.push(cur);
  // merge heading-only sections into the following one (e.g. "Seven Streams" kicker headings)
  const merged: typeof sections = [];
  for (const s of sections) {
    const prev = merged[merged.length - 1];
    if (prev && prev.blocks.length === 0 && prev.heading) {
      s.blocks.unshift({ t: "h", level: 3, text: s.heading || "" });
      s.heading = prev.heading;
      merged[merged.length - 1] = s;
    } else merged.push(s);
  }
  return merged;
}

/**
 * Numbered content sections: a small "01 · Kicker" eyebrow above the section heading, a readable prose column,
 * and grouped components (products, cards, galleries, reviews) that use the full content width.
 */
export function ContentSections({ blocks, introLabel = "Overview", cards = false }: { blocks: Block[]; introLabel?: string; cards?: boolean }) {
  const sections = toSections(blocks);
  return (
    <div className="container">
      {sections.map((s, i) => {
        const kicker = s.heading ? sectionKicker(s.heading) : introLabel;
        return (
          <section key={i} className={`content-section${s.heading ? "" : " content-section--intro"}`} aria-label={s.heading || introLabel}>
            {s.heading && (
              <header className="content-section__head">
                <p className="section-eyebrow t-label">
                  <span className="content-section__index" aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {kicker.toLowerCase() !== s.heading.toLowerCase() && <span>{kicker}</span>}
                </p>
                <h2 className="content-section__title">{s.heading}</h2>
              </header>
            )}
            <div className="prose content-section__body">
              <BlockList blocks={s.blocks} cards={cards} />
            </div>
          </section>
        );
      })}
    </div>
  );
}

function sectionKicker(h: string) {
  if (/faq|frequently asked/i.test(h)) return "FAQ";
  if (/disclosure/i.test(h)) return "Disclosures";
  if (/review|testimonial|patients? say/i.test(h)) return "Patient stories";
  if (/product/i.test(h)) return "Products";
  const words = h.split(/\s+/);
  return words.length <= 3 ? h : words.slice(0, 3).join(" ") + "…";
}
