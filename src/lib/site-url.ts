const BASE_PATH = (process.env.NEXT_PUBLIC_BASE_PATH || "").replace(/\/+$/, "");
const SITE_ORIGIN = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");

/**
 * Only the real healthsourcechiro.com deployment may be indexed. Every other host (the GitHub Pages
 * preview, localhost) is a copy of that site's content, so it ships `noindex` to avoid competing with
 * it as duplicate content. NEXT_PUBLIC_ALLOW_INDEXING=1 forces indexing on for another final domain.
 */
export const INDEXABLE =
  process.env.NEXT_PUBLIC_ALLOW_INDEXING === "1" || /(^|\.)healthsourcechiro\.com$/i.test(new URL(SITE_ORIGIN).hostname);

export function assetPath(path: string): string {
  if (!BASE_PATH || !path.startsWith("/") || path.startsWith("//") || path === BASE_PATH || path.startsWith(`${BASE_PATH}/`)) {
    return path;
  }
  return `${BASE_PATH}${path}`;
}

export function absoluteSiteUrl(path: string): string {
  return `${SITE_ORIGIN}${assetPath(path)}`;
}

/** Prefix root-relative URLs embedded in the migrated content for project Pages hosting. */
export function prefixInternalHtmlUrls(html: string): string {
  return html.replace(/(\b(?:href|src)=["'])(\/(?!\/)[^"']*)(["'])/gi, (_match, before: string, path: string, after: string) => `${before}${assetPath(path)}${after}`);
}
