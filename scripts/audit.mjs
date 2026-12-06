#!/usr/bin/env node
/**
 * Generates CONTENT_AUDIT.md from the crawl log, extracted content and media manifest.
 * Usage: node scripts/audit.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = async (p) => JSON.parse(await fs.readFile(path.join(ROOT, p), 'utf8'));
const crawl = await read('research/crawl-log.json');
const pages = await read('src/content/pages.json');
const clinics = await read('src/content/clinics.json');
const site = await read('src/content/site.json');
const manifest = await read('research/media-manifest.json').catch(() => ({}));
const queue = await read('research/media-queue.json');
const routeCheck = await read('research/route-check.json').catch(() => null);

const count = (pred) => pages.reduce((n, p) => n + p.blocks.filter(pred).length, 0);
const sum = (t) => pages.reduce((n, p) => n + p.blocks.filter((b) => b.t === t).reduce((m, b) => m + b.items.length, 0), 0);
const imgCount = pages.reduce((n, p) => n + p.blocks.reduce((m, b) => m + (b.t === 'img' ? 1 : b.t === 'gallery' ? b.items.length : 0), 0) + (p.heroImage ? 1 : 0), 0);

// raw-HTML scan for embedded video (outside the footer)
let iframes = 0;
const iframePages = [];
for (const p of crawl.pages.filter((x) => x.file)) {
  const html = await fs.readFile(path.join(ROOT, p.file), 'utf8');
  const main = html.replace(/<footer[\s\S]*<\/footer>/i, '');
  const nIf = (main.match(/<iframe[^>]+(youtube|vimeo|wistia)/gi) || []).length + (main.match(/data-(?:youtube|vimeo)|lite-youtube|youtube\.com\/embed/gi) || []).length;
  if (nIf) {
    iframes++;
    iframePages.push(new URL(p.url).pathname);
  }
}
// forms inside the page content (flagged by extract.mjs; excludes the site-wide footer newsletter form)
const formPages = pages.filter((p) => p.hadForm).map((p) => p.path);
const forms = formPages.length;

const byType = pages.reduce((m, p) => ((m[p.type] = (m[p.type] || 0) + 1), m), {});
const bySitemap = crawl.pages.reduce((m, p) => ((m[p.sitemap] = (m[p.sitemap] || 0) + 1), m), {});
const redirects = crawl.pages.filter((p) => p.finalUrl);
const omitted = pages.reduce((m, p) => {
  for (const s of p.sharedSectionsOmitted) {
    const key = /ready to live life/i.test(s) ? 'Ready To Live Life Pain-Free?' : s;
    m[key] = (m[key] || 0) + 1;
  }
  return m;
}, {});
const mediaOk = Object.values(manifest).filter((m) => m.local).length;
const mediaFail = Object.entries(manifest).filter(([, m]) => m.failed);
const mediaPending = queue.filter((q) => !manifest[q.original]).length;
const withTeam = clinics.filter((c) => c.details?.team.length).length;
const doctors = clinics.reduce((n, c) => n + (c.details?.team.length || 0), 0);
const reviews = clinics.reduce((n, c) => n + (c.details?.reviews.length || 0), 0);
const offers = clinics.filter((c) => c.details?.offerPrice).length;

const ROUTES = {
  home: '/',
  page: '/[...slug] (about, process, testimonials, payment assistance, schedule appointment, sitemap)',
  legal: '/[...slug] (privacy, terms, HIPAA, accessibility, good faith estimate)',
  'blog-index': '/blog/',
  post: '/blog/[slug]/',
  'blog-categories': '/blog/[slug]/ (categories)',
  'blog-category': '/blog/category/[...slug]/',
  finder: '/find-clinic/ (client-side finder over scraped clinic data)',
  franchise: '/[...slug] (franchise section)',
  'franchise-post': '/[...slug] (franchise blog)',
  clinic: '/location/[slug]/',
  'condition-index': '/pain-injuries/',
  condition: '/pain-injuries/[[...slug]]/',
  products: '/[...slug] (products)',
  'service-index': '/service/',
  service: '/service/[slug]/',
};

const md = `# Content audit — HealthSource → Next.js migration

Generated ${new Date().toISOString()} by \`scripts/audit.mjs\` from \`research/crawl-log.json\`, \`src/content/*.json\` and \`research/media-manifest.json\`.

## 1. Crawl scope

- Source: ${crawl.origin} (crawled ${crawl.crawledAt})
- Discovery: Yoast sitemap index → ${crawl.sitemaps.length} child sitemaps (${crawl.sitemaps.map((s) => '`' + path.basename(s) + '`').join(', ')}).
- Only \`www.healthsourcechiro.com\` URLs were fetched. Third-party domains linked from the site (careers sites, patient portal, hsfranchising.com, CareCredit, Apex Longevity, social networks, Google Maps) were **not** crawled; they are kept as outbound links.
- robots.txt respected: \`/wp-json/\`, \`/wp-admin/\`, \`/wp-content/themes/\`, \`/wp-content/plugins/\`, feeds and search were not requested. Images come only from \`/wp-content/uploads/\` (explicitly allowed).
- Politeness: sequential requests with a 0.7–1.5 s delay. The server returned HTTP 429 (rate limit) for part of the first pass; the crawler was stopped, given Retry-After/exponential back-off, and re-run. Final result below.

| Sitemap | URLs |
| --- | ---: |
${Object.entries(bySitemap)
  .map(([k, v]) => `| ${k} | ${v} |`)
  .join('\n')}
| **Total** | **${crawl.total}** |

- Fetched OK: **${crawl.ok} / ${crawl.total}**; failures: **${crawl.failed.length}**${crawl.failed.length ? ' — ' + crawl.failed.map((f) => `${f.url} (${f.status})`).join(', ') : ''}.
- Redirects: ${redirects.length ? redirects.map((r) => `\`${new URL(r.url).pathname}\` → \`${r.finalUrl}\``).join('; ') : 'none'}. (The source \`/service/\` URL redirects to the clinic finder, so the new \`/service/\` index is built from the 19 crawled service pages instead.)
- Not in any sitemap and therefore not migrated: per-clinic \`/location/<slug>/schedule-appointment/\` booking pages (kept as links to the official scheduler), search results, paginated archives.

## 2. Migrated pages

| Type | Pages | New route |
| --- | ---: | --- |
${Object.entries(byType)
  .map(([k, v]) => `| ${k} | ${v} | \`${ROUTES[k] || ''}\` |`)
  .join('\n')}
| **Total** | **${pages.length}** | |

Every crawled URL keeps its original path (trailing slash included). ${routeCheck ? `Route check (\`scripts/check-routes.mjs\` against the production build, ${routeCheck.checkedAt}): **${routeCheck.sourceOk}/${routeCheck.sourcePaths}** source paths return 200; **${routeCheck.internalLinks}** distinct internal links checked, **${routeCheck.brokenLinks.length}** broken.` : 'Route check not yet run.'}

## 3. Extracted content (all pages)

| Item | Count |
| --- | ---: |
| Headings (h2–h4) | ${count((b) => b.t === 'h')} |
| Paragraphs | ${count((b) => b.t === 'p')} |
| Lists | ${count((b) => b.t === 'list')} |
| Images placed in content (incl. heroes) | ${imgCount} |
| FAQ question/answer pairs | ${sum('faq')} |
| Testimonials / quotes on pages | ${sum('quotes')} |
| Tables | ${count((b) => b.t === 'table')} |
| Call-to-action links | ${count((b) => b.t === 'cta')} |
| Homepage patient reviews | ${site.reviews.length} |

Per-page counts with source URLs: \`research/content-inventory.json\`.

### Clinics

- **${clinics.length}** clinics in ${new Set(clinics.map((c) => c.state)).size} states from the official finder's embedded \`locations_data\` (address, ZIP, coordinates, phone, hours, directions, official appointment URL) — **${clinics.filter((c) => c.crawled).length}** also have a crawled detail page.
- Clinic detail extraction: ${withTeam} clinics list a team (**${doctors}** doctor profiles with bio/education/photo), **${reviews}** patient reviews (from each page's schema.org data, with first name and source), ${offers} clinic-specific New Patient Offer prices, clinic e-mail, services and "Services That Go Beyond" descriptions.
- Clinics without a team section on the source: ${clinics
  .filter((c) => !c.details?.team.length)
  .map((c) => c.slug)
  .join(', ')}.

## 4. Media

- Referenced public images: **${queue.length}**; downloaded locally to \`public/media\` (WebP, ≤1800 px wide; SVG icons kept as SVG): **${mediaOk}**; failed: **${mediaFail.length}**${mediaPending ? `; not yet attempted: ${mediaPending}` : ''}.
${mediaFail.length ? mediaFail.map(([u, m]) => `  - ${u} (${m.status})`).join('\n') : ''}
- Official logos: \`public/brand/HealthSource-Logo-1.svg\` (square), \`HealthSource-Logo-full.svg\` (horizontal), favicon PNG — from \`/wp-content/uploads/\`.
- Images that failed to download are omitted from the page (the site never hot-links the source).

## 5. Intentional omissions and differences

- **Site-wide boilerplate sections** repeated on many source pages are rendered once by shared components instead of being duplicated in every page body (content preserved, layout differs):
${Object.entries(omitted)
  .map(([k, v]) => `  - "${k}" — removed from ${v} page bodies`)
  .join('\n')}
  "Why Choose HealthSource" appears as the homepage cards (text captured into \`site.json\`); "Ready To Live Life Pain-Free?" is the closing CTA on every page.
- **Forms**: ${forms} pages contain a Gravity Form in their content (${formPages.join(', ')}), and every page has the footer newsletter sign-up. There is no backend, so no form is reproduced and no success state is faked: those pages show a notice linking to the original page's form, \`/schedule-appointment/\` embeds the clinic finder instead of the location picker, and all appointment CTAs link to each clinic's official \`/location/<slug>/schedule-appointment/\` scheduler.
- **Embedded video** (${iframes} pages embed YouTube: ${iframePages.join(', ') || 'none'}): ${pages.reduce((n, p) => n + p.blocks.filter((b) => b.t === 'video').length, 0)} videos are kept as titled outbound \"Watch on YouTube\" links instead of third-party embeds.
- **Interactive widgets** (carousels, tabs, location modal, Google Map) are re-implemented as static layouts, native \`<details>\` accordions, and a client-side clinic finder with an SVG locator map (no third-party map tiles).
- **Clinic finder ZIP search**: exact ZIP matches are shown first; for a ZIP without a clinic, distances are estimated from clinics sharing the ZIP prefix and labelled "approximate". "Use my location" uses the browser Geolocation API (exact distances). The finder also links to the official finder.
- **E-commerce**: the source products pages are informational ("In-clinic only"); no cart/checkout existed, none was added.
- **Testimonials**: only reviews published on the source are shown, attributed exactly as on the source (first name / source). No testimonials, statistics or clinic details were invented. Homepage figures ("250+ licensed chiropractors", "25,000+ five-star ratings") are quoted from the source; clinic and state counts are computed from the finder data.
- **Legal**: the footer offer disclaimer is reproduced verbatim on every page; page-level disclosures (e.g. Payment Assistance) are kept in the page body; legal pages are migrated in full.
`;

await fs.writeFile(path.join(ROOT, 'CONTENT_AUDIT.md'), md);
console.log('CONTENT_AUDIT.md written');
