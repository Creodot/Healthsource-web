<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project rules

- Never name the external design reference (its name, domain/URL, site-builder platform or designer credit) anywhere in this repository — code, comments, docs, data or file names. Describe design and behaviour neutrally. Reference research material lives outside the repo (e.g. `/tmp/healthsource-design-reference/`).

- Keep HealthSource logo marks square with sharp corners; do not round the logo or use a circular logo badge.
- Corner radii (user preference, do not regress either way):
  - Buttons, inputs/selects/form shells, cards/tiles, panels, notices, image frames, chips and focus rings: moderate 8px radius via the `--radius`/`--radius-lg` tokens (= 8px; don't hard-code radii). Never pill-shaped, never large radii. Full-width bars/sections (navbar, CTA band) stay flush.
  - Logos stay sharp-cornered (0): the navbar HS-only square mark, the lockup and the CTA badge.
  - Naturally circular details stay round: map location dots, status/icon dots, small circular arrow/play icon controls (incl. the services index arrows), source artwork icons and the closing-CTA spotlight disc.
  - Don't blanket-round or blanket-square everything; set radii per component.
- Live navbar: official square HS-only mark immediately left of the official horizontal lockup (never distorted); right side: underlined "Find a Clinic", the click-to-call phone link "(803) 939-0785" (`tel:+18039390785`, icon-only with an accessible label on small screens) and a MENU trigger. No drop shadow — only a hairline bottom border matched to light/dark. The bar is section-aware: transparent over the hero photo, image page-heroes and the gradient CTA (`data-nav-theme="photo"|"gradient"`); elsewhere it takes the exact background of the full-width section under it (white, black, gray…) and flips its foreground/lockup for contrast. Sections can force a theme with `data-nav-theme`; otherwise the measured section background decides (cards are ignored). The clinic finder is white. The full-height MENU panel stays dark; on desktop it has no duplicate logo, Pain + Injuries uses a rotating down-chevron, and "More from HealthSource" links stack one per row.
- Button colours (user preference, supersedes the earlier navy rule — do not revert): EVERY filled primary button site-wide (shared `.btn`, `.btn--brand`, hero Search, finder Search, Find a Clinic/Book/booking buttons, content CTA buttons, video links, active pill/segmented toggles) is the exact logo red `--brand` #EB0045, hover `--brand-ink`, red focus ring (white ring where red sits on the red CTA/dark bands if needed). Never navy/blue or black filled buttons. Secondary buttons (`.btn--ghost`, "Learn more") stay neutral gray, including on hover. Navy `--primary`/`--navy` remains only for logo, text/link accents, map active pin and illustrations.
- Homepage FAQ: the heading and the "Have any other questions?" contact live in ONE sticky block (desktop ≥992px wide and ≥640px tall only) that releases at the section end; never make them separate sticky/positioned siblings.
- Homepage About section = user-selected option D "Bento tiles" (supersedes option B "Proof-led"; do not revert): a 12-column tile grid — gray intro tile ("About HealthSource" label, headline "Welcome to HealthSource — the most modern, highest-quality chiropractic care." with "highest-quality" in brand red, short intro), red 25,000+ tile, navy "Laser Therapy + Spinal Decompression" tile, gray 250+ (licensed chiropractors at 130+ locations) tile and a bordered "What to expect" list tile with the four source features. Tiles collapse to two columns ≤1100px and one column ≤767px. Text-led: no photo and no extra CTA row; copy only from the existing cards/source.
- Closing CTA has no logo; footer is a compact brand column + four link columns with a readable disclosures block (`#disclosures` must stay, linked from offer asterisks).
- Clinic finder: compact single-row search — one Location combobox (city, state, ZIP or clinic; its dropdown offers "Use my current location", which is the only thing that triggers geolocation) + Service + Search; no separate State or Open-today filters. Each listing shows today's published hours plus an expandable full week (split shifts kept; "Hours not published — call the clinic" when unknown). location-first results list (~58%) beside a sticky real map (Leaflet + OpenStreetMap tiles with attribution, no API key). Listing images must be the clinic's own photo or its doctor's portrait (never shared brand photos) or a branded placeholder; "Book appointment" always links to the clinic's official scheduler; show published hours, never invented availability. Map gestures stay map-local (`attachZoomGestures` in ClinicMap): trackpad pinch / Ctrl-⌘+wheel and Safari `gesture*` events zoom the map (non-passive listeners on the map element only); plain wheel keeps scrolling the page (hint shown); Leaflet handles touch pinch; never disable browser zoom globally or touch the viewport meta. The sticky search bar is shifted so it never covers the map/zoom controls when the map releases. Verify with `node scripts/map-zoom-check.mjs`.
- Images: always the genuine HealthSource photograph at the best available resolution — never upscale, AI-enhance or substitute real clinic/doctor photos. `scripts/upgrade-media.mjs` swaps WordPress size-variants for their full-size originals (one high-quality WebP master per photograph, long edge ≤2560, originals backed up in `research/media-backup/`, `--restore` reverts); `tw` keeps the source page's design width so layout logic (`designWidth`) is unchanged. next/image serves AVIF→WebP; `sizes` must reflect the real box including `object-fit: cover` crops (full-bleed heroes request >100vw on portrait screens); `priority` only for the LCP image. Audit with `node scripts/image-audit.mjs before|after`.

- No visible breadcrumbs anywhere on the site (user preference); page heroes start with their eyebrow/title.
