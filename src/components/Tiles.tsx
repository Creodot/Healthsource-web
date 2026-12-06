import Link from "next/link";
import { designWidth, type Img } from "@/lib/content";
import { Pic } from "./Pic";

export type TileItem = { href: string; title: string; text?: string; meta?: string; image?: Img | null; cta?: string };

/** `eagerFirst`: the first tile is above the fold (e.g. service index on phones), so it must not lazy-load. */
export function Tiles({ items, eagerFirst }: { items: TileItem[]; eagerFirst?: boolean }) {
  return (
    <ul className="tiles" style={{ listStyle: "none", padding: 0 }}>
      {items.map((t, i) => {
        const icon = t.image && (t.image.src.endsWith(".svg") || designWidth(t.image) < 300);
        return (
          <li key={t.href} className="reveal">
            <Link href={t.href} className="tile">
              {t.image && t.image.src.startsWith("/") && (
                <div className={`tile__media${icon ? " tile__media--icon" : ""}`}>
                  <Pic img={t.image} fill sizes="(max-width: 767px) 150vw, 480px" alt="" priority={eagerFirst && i === 0} />
                </div>
              )}
              <div className="tile__body">
                {t.meta && <span className="tile__meta t-label">{t.meta}</span>}
                <h3 className="tile__title">{t.title}</h3>
                {t.text && <p className="tile__text">{t.text}</p>}
                <span className="tile__go">
                  {t.cta || "Learn more"} <span aria-hidden="true">→</span>
                </span>
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
