# Content audit — HealthSource → Next.js migration

Generated 2026-12-06T17:07:10.778Z by `scripts/audit.mjs` from `research/crawl-log.json`, `src/content/*.json` and `research/media-manifest.json`.

## 1. Crawl scope

- Source: https://www.healthsourcechiro.com (crawled 2026-12-06T16:30:56.321Z)
- Discovery: Yoast sitemap index → 8 child sitemaps (`post-sitemap.xml`, `page-sitemap.xml`, `franchise-page-sitemap.xml`, `location-sitemap.xml`, `pain-injury-sitemap.xml`, `service-sitemap.xml`, `category-sitemap.xml`, `product-category-sitemap.xml`).
- Only `www.healthsourcechiro.com` URLs were fetched. Third-party domains linked from the site (careers sites, patient portal, hsfranchising.com, CareCredit, Apex Longevity, social networks, Google Maps) were **not** crawled; they are kept as outbound links.
- robots.txt respected: `/wp-json/`, `/wp-admin/`, `/wp-content/themes/`, `/wp-content/plugins/`, feeds and search were not requested. Images come only from `/wp-content/uploads/` (explicitly allowed).
- Politeness: sequential requests with a 0.7–1.5 s delay. The server returned HTTP 429 (rate limit) for part of the first pass; the crawler was stopped, given Retry-After/exponential back-off, and re-run. Final result below.

| Sitemap | URLs |
| --- | ---: |
| post-sitemap.xml | 22 |
| page-sitemap.xml | 15 |
| franchise-page-sitemap.xml | 17 |
| location-sitemap.xml | 144 |
| pain-injury-sitemap.xml | 18 |
| service-sitemap.xml | 20 |
| category-sitemap.xml | 16 |
| product-category-sitemap.xml | 10 |
| **Total** | **262** |

- Fetched OK: **262 / 262**; failures: **0**.
- Redirects: `/service/` → `https://www.healthsourcechiro.com/find-clinic/`. (The source `/service/` URL redirects to the clinic finder, so the new `/service/` index is built from the 19 crawled service pages instead.)
- Not in any sitemap and therefore not migrated: per-clinic `/location/<slug>/schedule-appointment/` booking pages (kept as links to the official scheduler), search results, paginated archives.

## 2. Migrated pages

| Type | Pages | New route |
| --- | ---: | --- |
| home | 1 | `/` |
| page | 6 | `/[...slug] (about, process, testimonials, payment assistance, schedule appointment, sitemap)` |
| legal | 5 | `/[...slug] (privacy, terms, HIPAA, accessibility, good faith estimate)` |
| blog-index | 1 | `/blog/` |
| post | 21 | `/blog/[slug]/` |
| blog-categories | 1 | `/blog/[slug]/ (categories)` |
| blog-category | 16 | `/blog/category/[...slug]/` |
| finder | 1 | `/find-clinic/ (client-side finder over scraped clinic data)` |
| franchise | 14 | `/[...slug] (franchise section)` |
| franchise-post | 3 | `/[...slug] (franchise blog)` |
| clinic | 144 | `/location/[slug]/` |
| condition-index | 1 | `/pain-injuries/` |
| condition | 17 | `/pain-injuries/[[...slug]]/` |
| products | 11 | `/[...slug] (products)` |
| service-index | 1 | `/service/` |
| service | 19 | `/service/[slug]/` |
| **Total** | **262** | |

Every crawled URL keeps its original path (trailing slash included). Route check (`scripts/check-routes.mjs` against the production build, 2026-12-06T17:06:58.875Z): **262/262** source paths return 200; **261** distinct internal links checked, **0** broken.

## 3. Extracted content (all pages)

| Item | Count |
| --- | ---: |
| Headings (h2–h4) | 1148 |
| Paragraphs | 1548 |
| Lists | 414 |
| Images placed in content (incl. heroes) | 835 |
| FAQ question/answer pairs | 169 |
| Testimonials / quotes on pages | 224 |
| Tables | 1 |
| Call-to-action links | 1310 |
| Homepage patient reviews | 8 |

Per-page counts with source URLs: `research/content-inventory.json`.

### Clinics

- **144** clinics in 31 states from the official finder's embedded `locations_data` (address, ZIP, coordinates, phone, hours, directions, official appointment URL) — **144** also have a crawled detail page.
- Clinic detail extraction: 135 clinics list a team (**359** doctor profiles with bio/education/photo), **2685** patient reviews (from each page's schema.org data, with first name and source), 130 clinic-specific New Patient Offer prices, clinic e-mail, services and "Services That Go Beyond" descriptions.
- Clinics without a team section on the source: milton, naperville, oviedo, pleasanton, south-bradenton, south-round-rock, st-peters, thousand-oaks, woodbridge.

## 4. Media

- Referenced public images: **1245**; downloaded locally to `public/media` (WebP, ≤1800 px wide; SVG icons kept as SVG): **1244**; failed: **1**.
  - https://www.healthsourcechiro.com/wp-content/uploads/2024/10/HS-of-Creekside-Exterior.jpg (404)
- Official logos: `public/brand/HealthSource-Logo-1.svg` (square), `HealthSource-Logo-full.svg` (horizontal), favicon PNG — from `/wp-content/uploads/`.
- Images that failed to download are omitted from the page (the site never hot-links the source).

## 5. Intentional omissions and differences

- **Site-wide boilerplate sections** repeated on many source pages are rendered once by shared components instead of being duplicated in every page body (content preserved, layout differs):
  - "Why Choose HealthSource" — removed from 179 page bodies
  - "Ready To Live Life Pain-Free?" — removed from 147 page bodies
  - "Related Blogs" — removed from 19 page bodies
  - "Let Us Help You Get Back to Living Pain-Free" — removed from 2 page bodies
  "Why Choose HealthSource" appears as the homepage cards (text captured into `site.json`); "Ready To Live Life Pain-Free?" is the closing CTA on every page.
- **Forms**: 18 pages contain a Gravity Form in their content (/franchise/, /franchise/blog/, /franchise/blog/interview-dr-chris-tomshack/, /franchise/blog/interview-dr-maz-nejad/, /franchise/blog/interview-healthsource-franchise-owner/, /franchise/request-franchise-information/, /franchise/research/demand-for-chiropractic-health-services/, /franchise/research/franchisee-testimonials/, /franchise/research/healthsource-faqs/, /franchise/research/healthsource-franchise-training-and-support/, /franchise/research/healthsource-thriving-in-a-rich-franchisee-culture/, /franchise/research/how-much-does-a-healthsource-chiropractic-franchise-cost/, /franchise/research/meet-the-healthsource-franchise-team/, /franchise/research/next-steps/, /franchise/research/seven-unique-revenue-streams/, /franchise/research/the-healthsource-story/, /franchise/research/what-is-a-healthsource-franchise/, /schedule-appointment/), and every page has the footer newsletter sign-up. There is no backend, so no form is reproduced and no success state is faked: those pages show a notice linking to the original page's form, `/schedule-appointment/` embeds the clinic finder instead of the location picker, and all appointment CTAs link to each clinic's official `/location/<slug>/schedule-appointment/` scheduler.
- **Embedded video** (8 pages embed YouTube: /blog/jaw-pain-headaches-and-tmj-disorder/, /franchise/, /franchise/research/what-is-a-healthsource-franchise/, /franchise/research/the-healthsource-story/, /franchise/research/demand-for-chiropractic-health-services/, /franchise/research/franchisee-testimonials/, /franchise/research/healthsource-thriving-in-a-rich-franchisee-culture/, /franchise/research/healthsource-franchise-training-and-support/): 20 videos are kept as titled outbound "Watch on YouTube" links instead of third-party embeds.
- **Interactive widgets** (carousels, tabs, location modal, Google Map) are re-implemented as static layouts, native `<details>` accordions, and a client-side clinic finder with an SVG locator map (no third-party map tiles).
- **Clinic finder ZIP search**: exact ZIP matches are shown first; for a ZIP without a clinic, distances are estimated from clinics sharing the ZIP prefix and labelled "approximate". "Use my location" uses the browser Geolocation API (exact distances). The finder also links to the official finder.
- **E-commerce**: the source products pages are informational ("In-clinic only"); no cart/checkout existed, none was added.
- **Testimonials**: only reviews published on the source are shown, attributed exactly as on the source (first name / source). No testimonials, statistics or clinic details were invented. Homepage figures ("250+ licensed chiropractors", "25,000+ five-star ratings") are quoted from the source; clinic and state counts are computed from the finder data.
- **Legal**: the footer offer disclaimer is reproduced verbatim on every page; page-level disclosures (e.g. Payment Assistance) are kept in the page body; legal pages are migrated in full.
