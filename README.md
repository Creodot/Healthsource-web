# HealthSource Chiropractic — Next.js site

A multi-page Next.js (App Router, TypeScript) rebuild of [healthsourcechiro.com](https://www.healthsourcechiro.com/) using the
public site's content, logo and imagery, presented in an editorial black/white layout keyed to the HealthSource brand.

- **262 migrated pages**, original URL paths preserved (trailing slashes included)
- **144 clinic pages** + a working clinic finder (city/state/ZIP search, "use my location", URL-shareable queries)
- All imagery served locally from `public/media` (downloaded from the public `/wp-content/uploads/` folder)
- Repeatable extraction pipeline in `scripts/` with a crawl log, content inventory and audit

See **[CONTENT_AUDIT.md](./CONTENT_AUDIT.md)** for migrated counts, crawl scope and omissions.

## Run it

Requires Node 20+ (tested with Node 25, npm 11).

```bash
npm install
npm run dev            # http://localhost:3000
```

Production build:

```bash
npm run build
npm start              # http://localhost:3000  (or: npx next start -p 3100)
```

Set `NEXT_PUBLIC_SITE_URL` (e.g. `https://example.com`) before building to get absolute canonical / Open Graph / sitemap URLs.

## Content pipeline (repeatable)

The content in `src/content/*.json` and `public/media` is generated — re-run the pipeline to refresh it:

| Command | What it does |
| --- | --- |
| `npm run content:crawl` | Reads the Yoast sitemap index, fetches every `www.healthsourcechiro.com` URL (robots.txt-aware, 1.5 s delay, Retry-After/back-off on 429) and caches raw HTML in `research/raw/pages`. Writes `research/crawl-log.json`. Pass `--refresh` to refetch cached pages. |
| `npm run content:extract` | Parses cached HTML into structured blocks (headings, paragraphs, lists, images, FAQs, quotes, tables, CTAs), clinic data (finder JSON + per-clinic team/reviews/hours/offer) and site chrome (nav, disclaimer, reviews). Writes `src/content/{pages,clinics,site}.json`, `research/media-queue.json`, `research/content-inventory.json`. |
| `npm run content:media` | Downloads every referenced image from `/wp-content/uploads/` into `public/media` (WebP ≤1800 px; SVG kept) and writes `research/media-manifest.json`. Run `content:extract` again afterwards so pages point at the local files. |
| `npm run content:audit` | Regenerates `CONTENT_AUDIT.md`. |
| `npm run check:routes` | With a production server on port 3100, checks that every crawled path and every internal link returns 200 (`research/route-check.json`). |
| `npm run verify:ui` | Playwright screenshots (desktop + mobile, menu open, key templates) against a running dev server. |

`npm run content:all` runs crawl → extract → media → extract → audit.

## Project structure

```
src/
  app/
    page.tsx                       Home (editorial section sequence)
    [...slug]/page.tsx             About, legal, payment, schedule, sitemap, franchise, products
    service/ , service/[slug]/     Services index + 19 service pages
    pain-injuries/[[...slug]]/     Conditions index, categories and condition pages
    blog/ , blog/[slug]/ , blog/category/[...slug]/
    location/[slug]/               144 clinic pages (hours, team, reviews, offer, booking)
    find-clinic/                   Clinic finder
    sitemap.ts, robots.ts, not-found.tsx
  components/                      Header (menu), Footer, Cta, ClinicFinder, Blocks renderer, …
  content/                         Generated JSON (do not hand-edit)
  lib/content.ts, lib/seo.ts       Typed content access + metadata helpers
scripts/                           crawl / extract / download-media / audit / check-routes / verify-ui
research/                          HealthSource source snapshots, crawl log, inventories, manifests
public/brand, public/media         Official logos and downloaded imagery
```

## Design notes

- **Homepage structure**: full-bleed photo hero with bottom-aligned display type and pill CTAs; "About" statement +
  numbered cards; black services intro followed by sticky, stacking service cards (they recede with a 3-D tilt via CSS scroll-driven
  animation); black "info" rows with stat / image / text; split statement list; ascending "bar" columns (used for Pain + Injuries
  categories instead of invented percentages); sticky patient-story rows; split FAQ accordion; warm-gradient two-tile CTA (tiles fill with a cursor-centred white disc on hover); black footer
  with a giant wordmark.
- **Type & colour**: Inter Tight at regular weight with tight negative tracking; a black/white system with a warm gradient keyed to
  HealthSource red `#EB0045` and navy `#1D252D`.
- **Inner pages** use the same grammar: dark page hero, then numbered sections in a ⅓ / ⅔ grid.

## Accessibility & behaviour

- Skip link, landmarks, one `h1` per page, breadcrumb `nav`, `aria-current` on active links.
- Menu: `aria-expanded`/`aria-controls`, focus moves into the panel, Tab is trapped while open, Escape and backdrop click close it,
  focus returns to the toggle, closes on navigation; the closed panel is `inert`.
- FAQs use native `<details>/<summary>`; finder results announce via a polite live region.
- `prefers-reduced-motion`: all entrance/scroll animations and transitions are disabled; sticky stacking falls back to normal flow.
- Scroll effects use CSS `animation-timeline: view()` as progressive enhancement (no effect in browsers without support).

## Honesty constraints

- No fabricated testimonials, statistics, clinic details or form submissions. Forms from the source (newsletter, franchise request,
  location picker) are not reproduced; pages that had one show a notice linking to the official page, and appointments go to each
  clinic's official online scheduler.
- The offer disclaimer from the source footer is reproduced verbatim on every page.

### Polished photography

Four official HealthSource photographs were polished with the built-in image-generation tool and connected to the homepage: the clinic hero, chiropractic care, progressive rehabilitation, and laser therapy. Originals remain intact. Edited assets are in `public/media/polished/`; source paths and prompt specifications are recorded in `research/IMAGE-POLISH.md`. These homepage overrides are separate from the repeatable source-content extraction pipeline.
