import Image from "next/image";
import type { Img } from "@/lib/content";
import { assetPath } from "@/lib/site-url";

type Props = {
  img: Img | null | undefined;
  /** Fill the (positioned) parent instead of using intrinsic size. */
  fill?: boolean;
  sizes?: string;
  priority?: boolean;
  alt?: string;
  className?: string;
};

/**
 * Renders a locally downloaded HealthSource image with next/image.
 * Images that were not downloaded (still pointing at the remote host) are skipped
 * so the site never hot-links the source.
 */
export function Pic({ img, fill, sizes = "100vw", priority, alt, className }: Props) {
  if (!img || !img.src || !img.src.startsWith("/")) return null;
  const svg = img.src.endsWith(".svg");
  const altText = alt ?? img.alt ?? "";
  const common = {
    src: assetPath(img.src),
    className,
    sizes,
    unoptimized: svg,
    ...(priority ? { preload: true, loading: "eager" as const } : {}),
  };
  if (fill) return <Image {...common} alt={altText} fill />;
  return <Image {...common} alt={altText} width={img.w || 800} height={img.h || 600} />;
}
