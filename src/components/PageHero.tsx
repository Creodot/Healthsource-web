import type { Img } from "@/lib/content";
import { Pic } from "./Pic";

type Crumb = { name: string; href?: string | null };

export function PageHero({
  eyebrow,
  title,
  lead,
  image,
  children,
}: {
  eyebrow?: string | null;
  title: string;
  lead?: string | null;
  image?: Img | null;
  crumbs?: Crumb[];
  children?: React.ReactNode;
}) {
  const hasImage = !!image && image.src.startsWith("/") && !image.src.endsWith(".svg");
  return (
    <section className={`page-hero${hasImage ? " page-hero--image" : ""}`} data-nav-theme={hasImage ? "photo" : "dark"}>
      {hasImage && (
        <div className="page-hero__media">
          {/* cover crop: on portrait screens the photo is scaled to the hero HEIGHT, so request more than 100vw */}
          <Pic img={image} fill priority sizes="(max-width: 767px) 230vw, (orientation: portrait) 160vw, 100vw" alt="" />
        </div>
      )}
      <div className="container page-hero__inner">
        <div className="page-hero__copy">
          {eyebrow && <p className="t-label muted-light page-hero__eyebrow rise">{eyebrow}</p>}
          <div>
            <h1 className="t-h1 page-hero__title balance rise" style={{ ["--d" as string]: "80ms" }}>
              {title}
            </h1>
            {lead && (
              <p className="page-hero__lead pretty rise" style={{ ["--d" as string]: "160ms" }}>
                {lead}
              </p>
            )}
            {children && (
              <div className="page-hero__actions rise" style={{ ["--d" as string]: "240ms" }}>
                {children}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
