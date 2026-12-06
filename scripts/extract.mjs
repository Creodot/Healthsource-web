#!/usr/bin/env node
/**
 * Extracts structured content from the cached HealthSource HTML (see crawl.mjs)
 * into JSON consumed by the Next.js app (src/content/*.json).
 *
 * Output:
 *  - src/content/pages.json    every migrated page: path, type, SEO, ordered content blocks
 *  - src/content/clinics.json  all clinics (finder data + per-clinic page details)
 *  - src/content/site.json     global nav, footer disclosures, homepage reviews, socials
 *  - research/media-queue.json every referenced public image (original URL)
 *  - research/content-inventory.json  per-page counts + source URLs (for the audit)
 *
 * Image URLs are mapped to local files when research/media-manifest.json
 * (written by download-media.mjs) contains them. Run order:
 *   node scripts/extract.mjs && node scripts/download-media.mjs && node scripts/extract.mjs
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import * as cheerio from 'cheerio';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const HOST = 'www.healthsourcechiro.com';
const ORIGIN = `https://${HOST}`;
const OUT = path.join(ROOT, 'src/content');

const crawl = JSON.parse(await fs.readFile(path.join(ROOT, 'research/crawl-log.json'), 'utf8'));
let manifest = {};
try {
  manifest = JSON.parse(await fs.readFile(path.join(ROOT, 'research/media-manifest.json'), 'utf8'));
} catch {}

const okPages = crawl.pages.filter((p) => p.status === 200 && p.file);
const crawledPaths = new Set(okPages.map((p) => new URL(p.url).pathname));
const mediaQueue = new Map();

/* ----------------------------------------------------------------- helpers */
const norm = (s = '') => s.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const decodeEntities = (s) => cheerio.load(`<p>${s}</p>`)('p').text();

function uploadPath(raw) {
  if (!raw || raw.startsWith('data:')) return null;
  const m = raw.match(/(wp-content\/uploads\/[^"'\s)?#]+)/);
  return m ? m[1] : null;
}

/** Registers an image and returns {src, w, h} (local if downloaded, else original). */
function media(raw, alt = '') {
  const up = uploadPath(raw);
  if (!up) return null;
  const original = `${ORIGIN}/${up}`;
  if (!mediaQueue.has(original)) mediaQueue.set(original, { original, nitro: raw.includes('nitropack_static') ? raw : undefined, alt });
  const local = manifest[original];
  if (local && local.local) return { src: local.local, w: local.w, h: local.h, alt: norm(alt), source: original };
  if (local && local.failed) return null; // download failed -> omit, recorded in audit
  return { src: original, w: 0, h: 0, alt: norm(alt), source: original };
}

function imgSrc($, el) {
  const $el = $(el);
  return $el.attr('nitro-lazy-src') || $el.attr('data-src') || $el.attr('data-lazy-src') || (($el.attr('src') || '').startsWith('data:') ? '' : $el.attr('src')) || '';
}

/** Map an href on the original site to a route in the new site (or keep it absolute). */
function mapHref(href = '') {
  href = href.trim();
  if (!href || href === '#') return null;
  if (/^(mailto|tel):/i.test(href)) {
    if (href.toLowerCase().startsWith('mailto:')) {
      try {
        return 'mailto:' + decodeURIComponent(href.slice(7));
      } catch {
        return href;
      }
    }
    return href;
  }
  let u;
  try {
    u = new URL(href, ORIGIN);
  } catch {
    return null;
  }
  if (u.host === HOST || u.host === 'healthsourcechiro.com') {
    if (/^\/wp-content\/uploads\//.test(u.pathname)) return u.href; // documents/pdfs stay on official host
    let p = u.pathname.endsWith('/') ? u.pathname : u.pathname + '/';
    if (crawledPaths.has(p)) return p + (u.hash || '');
    if (/\/location\/[^/]+\/schedule-appointment\/$/.test(p)) return u.href; // official booking flow
    if (p === '/') return '/';
    return u.href; // official page that was not part of the sitemap crawl
  }
  return u.href;
}

/** Sanitises inline HTML to a tiny whitelist: a, strong, em, b, i, br, sup, sub. */
function inlineHtml($, el) {
  const out = [];
  const walk = (node) => {
    for (const c of node.children || []) {
      if (c.type === 'text') out.push(escapeHtml(c.data.replace(/ /g, ' ')));
      else if (c.type === 'tag') {
        const t = c.tagName.toLowerCase();
        if (['script', 'style', 'svg', 'img', 'button', 'noscript'].includes(t)) continue;
        if (t === 'br') out.push('<br>');
        else if (t === 'a') {
          const href = mapHref($(c).attr('href'));
          if (href) {
            const ext = /^https?:/.test(href);
            out.push(`<a href="${escapeAttr(href)}"${ext ? ' target="_blank" rel="noopener noreferrer"' : ''}>`);
            walk(c);
            out.push('</a>');
          } else walk(c);
        } else if (['strong', 'b', 'em', 'i', 'sup', 'sub'].includes(t)) {
          const tag = t === 'b' ? 'strong' : t === 'i' ? 'em' : t;
          out.push(`<${tag}>`);
          walk(c);
          out.push(`</${tag}>`);
        } else walk(c);
      }
    }
  };
  walk(el);
  return out
    .join('')
    .replace(/\s+/g, ' ')
    .replace(/(<br>\s*){3,}/g, '<br><br>')
    .replace(/^(\s|<br>)+|(\s|<br>)+$/g, '')
    .replace(/<(strong|em)>\s*<\/\1>/g, '')
    .trim();
}
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s) => escapeHtml(s).replace(/"/g, '&quot;');

const INLINE = new Set(['a', 'strong', 'b', 'em', 'i', 'span', 'br', 'sup', 'sub', 'small', 'u', 'mark', 'abbr', 'time', 'cite', 'label', 'code']);

/** Sections that are site-wide boilerplate on the source. They are rendered once by
 *  shared components in the new site instead of being duplicated per page. */
const BOILERPLATE_HEADINGS = [
  /^why choose healthsource$/i,
  /^ready to live life,? pain-free\??$/i,
  /^let us help you get back to living pain-free$/i,
  /^related blogs$/i,
  /^join our newsletter/i,
];

function removeBoilerplate($, root) {
  const removed = [];
  root.find('h1,h2,h3,p').each((_, h) => {
    const text = norm($(h).text());
    if (!BOILERPLATE_HEADINGS.some((re) => re.test(text))) return;
    let sec = $(h);
    let cur = $(h).parent();
    while (cur.length && !cur.is('body, main, .wp-site-blocks, .entry-content, .page-content, .single-content')) {
      if (!norm(cur.text()).startsWith(text)) break;
      // never swallow a wrapper that also holds other real sections (e.g. FAQs next to a CTA banner)
      if (cur.find('h2').filter((_, x) => x !== h).length > 0) break;
      sec = cur;
      cur = cur.parent();
    }
    removed.push(text);
    sec.remove();
  });
  return [...new Set(removed)];
}

/** Button-like leaf labels that carry no content of their own. */
const NOISE = /^(find a clinic|find your clinic|schedule (an )?appointment|read more|see more( reviews)?|spec sheet|overview|details|learn more|more info|close|search|see all clinics|request information|get started|watch video|play|view all|load more|next|previous|prev|change location|directions)$/i;
const KNOWN_CTA = {
  'find a clinic': '/find-clinic/',
  'find your clinic': '/find-clinic/',
  'see all clinics': '/find-clinic/',
  'schedule appointment': '/schedule-appointment/',
  'schedule an appointment': '/schedule-appointment/',
  'request information': '/franchise/request-franchise-information/',
};
/** Turns a link/label into a CTA block, or null when it is navigation noise. */
function toCta(label, rawHref) {
  label = norm(label);
  if (!label || label.length > 60) return null;
  let href = mapHref(rawHref || '');
  const known = KNOWN_CTA[label.toLowerCase()];
  if (!href && known) href = known;
  if (!href) return null;
  if (/^(see more|read more|close|spec sheet|overview|details|play|next|prev|previous)$/i.test(label) && !/^\/|^https?:/.test(href)) return null;
  if (/^(spec sheet|overview|details)$/i.test(label)) return null;
  return { t: 'cta', label: label.replace(/^Find A Clinic$/, 'Find a Clinic'), href };
}

/** Walks the content root and returns ordered, de-duplicated blocks. */
function extractBlocks($, root, opts = {}) {
  const blocks = [];
  const seenText = new Set();
  const seenImg = new Set();
  let h1 = null;

  const push = (b) => {
    const last = blocks[blocks.length - 1];
    if (b.t === 'faq' && last && last.t === 'faq') return last.items.push(...b.items);
    if (b.t === 'quotes' && last && last.t === 'quotes') return last.items.push(...b.items);
    if (b.t === 'img' && last && last.t === 'gallery') return last.items.push(b);
    if (b.t === 'img' && last && last.t === 'img') {
      blocks[blocks.length - 1] = { t: 'gallery', items: [last, b] };
      return;
    }
    blocks.push(b);
  };
  const once = (key) => {
    const k = norm(key).toLowerCase();
    if (!k || seenText.has(k)) return false;
    seenText.add(k);
    return true;
  };

  const walk = (node) => {
    for (const c of node.children || []) {
      if (c.type === 'text') {
        const t = norm(c.data);
        if (t.length > 2 && node.tagName && !['ul', 'ol', 'table', 'tr'].includes(node.tagName) && once(t)) push({ t: 'p', html: escapeHtml(t) });
        continue;
      }
      if (c.type !== 'tag') continue;
      const tag = c.tagName.toLowerCase();
      const $c = $(c);
      if (tag === 'iframe') {
        // keep YouTube videos as outbound links (no third-party embed)
        const src = [$c.attr('nitro-og-src'), $c.attr('data-src'), $c.attr('src')].find((x) => x && /youtube(-nocookie)?\.com\/embed\//.test(x));
        const id = src && src.match(/embed\/([\w-]{6,})/)?.[1];
        if (id && once('video:' + id)) push({ t: 'video', id, title: norm($c.attr('title') || 'Video') });
        continue;
      }
      if (['script', 'style', 'noscript', 'svg', 'form', 'template', 'select', 'input', 'textarea', 'nav'].includes(tag)) continue;
      if ($c.is('[hidden], .screen-reader-text, .sr-only, .visually-hidden')) continue;

      if (/^h[1-6]$/.test(tag)) {
        const text = norm($c.text());
        if (!text) continue;
        if (tag === 'h1') {
          if (!h1) h1 = text;
          seenText.add(text.toLowerCase());
          continue;
        }
        if (!once(text)) continue;
        const level = tag === 'h2' ? 2 : tag === 'h3' ? 3 : 4;
        push({ t: 'h', level, text });
        continue;
      }
      if (tag === 'p') {
        const text = norm($c.text());
        if (!text) {
          walk(c);
          continue;
        }
        if (!once(text)) continue;
        const kids = $c.children().toArray();
        const onlyStrong = kids.length > 0 && kids.every((k) => ['strong', 'b'].includes(k.tagName)) && norm($c.children().text()) === text;
        if (onlyStrong && text.length < 140) push({ t: 'h', level: 3, text });
        else push({ t: 'p', html: inlineHtml($, c) });
        continue;
      }
      if (tag === 'ul' || tag === 'ol') {
        const items = $c
          .children('li')
          .toArray()
          .map((li) => inlineHtml($, li))
          .filter((h) => h && norm(cheerio.load(`<p>${h}</p>`)('p').text()).length > 0);
        const key = items.join('|');
        if (items.length && once(key)) push({ t: 'list', ordered: tag === 'ol', items });
        $c.find('img').each((_, im) => {
          const m = media(imgSrc($, im), $(im).attr('alt'));
          if (m && !seenImg.has(m.source)) {
            seenImg.add(m.source);
            push({ t: 'img', ...m });
          }
        });
        continue;
      }
      if (tag === 'blockquote') {
        const cite = norm($c.find('cite').text());
        $c.find('cite').remove();
        const text = norm($c.text());
        if (text && once(text)) push({ t: 'quotes', items: [{ text, cite }] });
        continue;
      }
      if (tag === 'img') {
        const m = media(imgSrc($, c), $c.attr('alt'));
        if (m && !seenImg.has(m.source)) {
          seenImg.add(m.source);
          push({ t: 'img', ...m });
        }
        continue;
      }
      if (tag === 'table') {
        const rows = $c
          .find('tr')
          .toArray()
          .map((tr) =>
            $(tr)
              .children('th,td')
              .toArray()
              .map((td) => inlineHtml($, td)),
          )
          .filter((r) => r.some(Boolean));
        if (rows.length && once(rows.flat().join('|'))) push({ t: 'table', rows });
        continue;
      }
      // accordion pattern: <div><button>Q</button><div>A</div></div>
      const kids = $c.children().toArray();
      if (kids.length === 2 && kids[0].tagName === 'button' && kids[1].tagName === 'div') {
        const q = norm($(kids[0]).text());
        const aEls = $(kids[1]).find('p, li').toArray();
        const a = aEls.length
          ? aEls.map((p) => (p.tagName === 'li' ? '• ' : '') + inlineHtml($, p)).filter(Boolean).join('<br><br>')
          : inlineHtml($, kids[1]);
        if (q && a && once(q)) push({ t: 'faq', items: [{ q, a }] });
        continue;
      }
      if (tag === 'button') continue;
      if (tag === 'a') {
        const label = norm($c.text());
        const cta = toCta(label, $c.attr('href'));
        if (cta) {
          if (once('cta:' + cta.label + cta.href)) push(cta);
          $c.find('img').each((_, im) => {
            const m = media(imgSrc($, im), $(im).attr('alt'));
            if (m && !seenImg.has(m.source)) {
              seenImg.add(m.source);
              push({ t: 'img', ...m });
            }
          });
          continue;
        }
        if (!label) {
          walk(c);
          continue;
        }
      }
      // leaf container with only inline children -> paragraph
      const blockKids = kids.filter((k) => !INLINE.has(k.tagName));
      if (!blockKids.length && !['a'].includes(tag)) {
        const text = norm($c.text());
        const soleA = $c.children('a').length === 1 && norm($c.children('a').text()) === text ? $c.children('a') : null;
        if (soleA || NOISE.test(text)) {
          const cta = toCta(text, soleA ? soleA.attr('href') : '#');
          if (cta && once('cta:' + cta.label + cta.href)) push(cta);
          continue;
        }
        if (text && text.length > 1 && once(text)) {
          const short = text.length < 90 && !/[.!?]$/.test(text);
          if (short && opts.leafAsLabel !== false) push({ t: 'label', text });
          else push({ t: 'p', html: inlineHtml($, c) });
        }
        $c.find('img').each((_, im) => {
          const m = media(imgSrc($, im), $(im).attr('alt'));
          if (m && !seenImg.has(m.source)) {
            seenImg.add(m.source);
            push({ t: 'img', ...m });
          }
        });
        continue;
      }
      walk(c);
    }
  };
  walk(root[0]);

  // tidy: merge "Common Causes of" + <h2>Back Pain</h2> style split headings
  const out = [];
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const n = blocks[i + 1];
    const plain = b.t === 'p' && !/<|&lt;/.test(b.html) && b.html.length < 60 && !/[.!?:]$/.test(b.html);
    if ((plain || b.t === 'label') && n && n.t === 'h') {
      n.text = `${b.t === 'p' ? decodeEntities(b.html) : b.text} ${n.text}`;
      continue;
    }
    if (b.t === 'p' && !b.html) continue;
    out.push(b);
  }
  return { h1, blocks: out };
}

function yoastGraph($) {
  const graph = [];
  $('script[type="application/ld+json"]').each((_, s) => {
    try {
      const j = JSON.parse($(s).html());
      if (j['@graph']) graph.push(...j['@graph']);
      else graph.push(j);
    } catch {}
  });
  return graph;
}
const typeIs = (x, t) => (Array.isArray(x['@type']) ? x['@type'].includes(t) : x['@type'] === t);

function pageType(p) {
  if (p === '/') return 'home';
  if (p === '/find-clinic/') return 'finder';
  if (/^\/location\/[^/]+\/$/.test(p)) return 'clinic';
  if (p === '/blog/') return 'blog-index';
  if (p === '/blog/categories/') return 'blog-categories';
  if (p.startsWith('/blog/category/')) return 'blog-category';
  if (p.startsWith('/blog/')) return 'post';
  if (p === '/service/') return 'service-index';
  if (p.startsWith('/service/')) return 'service';
  if (p === '/pain-injuries/') return 'condition-index';
  if (p.startsWith('/pain-injuries/')) return 'condition';
  if (p.startsWith('/franchise/blog/') && p !== '/franchise/blog/') return 'franchise-post';
  if (p.startsWith('/franchise/')) return 'franchise';
  if (p.startsWith('/products/')) return 'products';
  if (/privacy|terms|hipaa|accessibility|good-faith/.test(p)) return 'legal';
  return 'page';
}

/* --------------------------------------------------------------- per page */
const pages = [];
const clinicExtras = {};
const inventory = [];
let locationsData = null;
let site = null;

for (const entry of okPages) {
  const html = await fs.readFile(path.join(ROOT, entry.file), 'utf8');
  const $ = cheerio.load(html);
  $('br').before(' '); // keep words separated when reading .text()
  const p = new URL(entry.url).pathname;
  const type = pageType(p);

  const graph = yoastGraph($);
  const meta = (sel) => norm($(sel).attr('content') || '');
  const seoTitle = norm($('title').first().text());
  const description = meta('meta[name="description"]') || meta('meta[property="og:description"]');
  const ogImageRaw = meta('meta[property="og:image"]');
  const webPage = graph.find((x) => typeIs(x, 'WebPage')) || {};
  const article = graph.find((x) => typeIs(x, 'Article') || typeIs(x, 'BlogPosting'));
  const crumbs = (graph.find((x) => typeIs(x, 'BreadcrumbList'))?.itemListElement || []).map((i) => ({ name: decodeEntities(i.name || ''), href: i.item ? mapHref(i.item) : null }));

  if (type === 'finder') {
    const m = html.match(/var locations_data = (\[.*?\]);\s*\n/s);
    if (m) locationsData = JSON.parse(m[1]);
  }
  if (type === 'home') site = extractSite($);

  // content root
  const body = $('body').clone();
  const root = $('<div></div>').append(body.children());
  root.find('header.page-header, footer.page-footer, .page-footer').remove();
  const hadForm = root.find('.gform_wrapper').length > 0;
  root.find('template, script, style, noscript, .modal, .scroll-top, #wpadminbar, .location-details-duplicate, .cky-consent-container, .gform_wrapper').remove();
  const removedSections = removeBoilerplate($, root);

  if (type === 'clinic') {
    clinicExtras[p] = extractClinic($, root, graph);
    const mail = $('footer a[href^="mailto:"]').first().attr('href');
    if (mail) {
      try {
        clinicExtras[p].email = decodeURIComponent(mail.slice(7));
      } catch {}
    }
    clinicExtras[p].reviewLinks = $('footer a[href*="g.page"], footer a[href*="/reviews"], a[href*="g.page/r/"]')
      .toArray()
      .map((a) => ({ label: norm($(a).text()), href: $(a).attr('href') }))
      .filter((l, i, arr) => l.label && arr.findIndex((x) => x.href === l.href) === i);
  }

  const { h1, blocks } = extractBlocks($, root);
  // Page-hero pieces: a leading image, a short eyebrow heading and a short subtitle.
  let heroImage = null;
  let eyebrow = null;
  let subtitle = null;
  if (type !== 'home') {
    let i = 0;
    while (i < blocks.length && i < 6) {
      const b = blocks[i];
      if (b.t === 'img') {
        // only large photos become full-bleed heroes; smaller images stay inline
        if (!heroImage && !/\.svg$/i.test(b.src) && (b.w === 0 || b.w >= 1000)) {
          heroImage = blocks.splice(i, 1)[0];
          continue;
        }
        i++;
        continue;
      }
      const short = (b.t === 'h' || b.t === 'label') && b.text.length < 28;
      if (!eyebrow && short) {
        eyebrow = blocks.splice(i, 1)[0].text;
        continue;
      }
      if (eyebrow && short && type === 'post' && /^healthy living$/i.test(b.text)) {
        blocks.splice(i, 1);
        continue;
      }
      if (!subtitle && b.t === 'p' && !/[.!?]$/.test(decodeEntities(b.html)) && b.html.length < 120 && !/<a /.test(b.html)) {
        subtitle = decodeEntities(blocks.splice(i, 1)[0].html);
        continue;
      }
      if (!subtitle && type === 'post' && b.t === 'h' && b.text.length < 140) {
        subtitle = blocks.splice(i, 1)[0].text;
        continue;
      }
      break;
    }
  }
  const ogImage = ogImageRaw ? media(ogImageRaw, '') : null;
  const firstImg = blocks.find((b) => b.t === 'img') || blocks.find((b) => b.t === 'gallery')?.items[0];
  const title = h1 || decodeEntities(webPage.name || seoTitle).replace(/\s*[-–|]\s*HealthSource.*$/i, '');

  const page = {
    path: p,
    url: entry.url,
    sitemap: entry.sitemap,
    type,
    title,
    eyebrow,
    subtitle,
    heroImage,
    seoTitle: decodeEntities(seoTitle),
    description: decodeEntities(description),
    image: ogImage || (firstImg ? { src: firstImg.src, w: firstImg.w, h: firstImg.h, alt: firstImg.alt, source: firstImg.source } : null),
    published: article?.datePublished || webPage.datePublished || null,
    modified: article?.dateModified || webPage.dateModified || null,
    author: article?.author?.name || null,
    sections: article?.articleSection || [],
    keywords: article?.keywords || [],
    breadcrumbs: crumbs,
    sharedSectionsOmitted: removedSections,
    hadForm,
    blocks: type === 'clinic' ? [] : blocks,
  };
  pages.push(page);
  const count = (t) => blocks.filter((b) => b.t === t).length;
  inventory.push({
    path: p,
    source: entry.url,
    type,
    title,
    headings: count('h'),
    paragraphs: count('p'),
    lists: count('list'),
    images: count('img') + blocks.filter((b) => b.t === 'gallery').reduce((n, g) => n + g.items.length, 0),
    faqs: blocks.filter((b) => b.t === 'faq').reduce((n, f) => n + f.items.length, 0),
    quotes: blocks.filter((b) => b.t === 'quotes').reduce((n, f) => n + f.items.length, 0),
    sharedSectionsOmitted: removedSections,
  });
}

/* ------------------------------------------------------------ site chrome */
function extractSite($) {
  const header = $('header.page-header').first();
  // Mega menu groups: "Pain + Injuries", "Our Services", "About HS"
  const groups = [];
  header.find('button').each((_, b) => {
    const label = norm($(b).text());
    if (!label || label.length > 40) return;
    const li = $(b).closest('li');
    const links = li
      .find('a[href]')
      .toArray()
      .map((a) => ({ label: norm($(a).text()), href: mapHref($(a).attr('href')) }))
      .filter((l) => l.label && l.href);
    if (links.length) groups.push({ label, links });
  });
  const utility = header
    .find('a[href]')
    .toArray()
    .map((a) => ({ label: norm($(a).text()), href: mapHref($(a).attr('href')) }))
    .filter((l) => l.label && l.href && ['Products', 'Payment Assistance', 'Careers', 'Patient Portal', 'Franchise Opportunities', 'Healthy Living'].includes(l.label));

  const footer = $('footer.page-footer').first();
  const disclaimerP = footer.find('p').filter((_, el) => norm($(el).text()).startsWith('*Valid for new patients'));
  const disclaimerHtml = disclaimerP.length ? inlineHtml($, disclaimerP[0]) : '';
  const footerLinks = footer
    .find('a[href]')
    .toArray()
    .map((a) => ({ label: norm($(a).text()), href: mapHref($(a).attr('href')) }))
    .filter((l) => l.label && l.href);
  const social = footer
    .find('a[href*="facebook"], a[href*="instagram"], a[href*="linkedin"]')
    .toArray()
    .map((a) => ({ label: /facebook/.test($(a).attr('href')) ? 'Facebook' : /instagram/.test($(a).attr('href')) ? 'Instagram' : 'LinkedIn', href: $(a).attr('href') }));

  // homepage reviews: blockquote/cite or p + name
  const reviews = [];
  $('blockquote').each((_, q) => {
    const cite = norm($(q).find('cite').text());
    const c = $(q).clone();
    c.find('cite').remove();
    const text = norm(c.text());
    if (text) reviews.push({ text, name: cite });
  });

  const legalNote = norm($('*').filter((_, el) => $(el).children().length === 0 && /^\*Exclusions may apply/.test(norm($(el).text()))).first().text());
  const offerPrice = norm($('*').filter((_, el) => $(el).children().length === 0 && /^\$\d+\s*\*?$/.test(norm($(el).text()))).first().text());

  // "Why Choose HealthSource" (rendered once as homepage cards instead of on every page)
  const whyH = $('h2').filter((_, h) => /why choose healthsource/i.test($(h).text())).first();
  let whySec = whyH;
  for (let i = 0; i < 6 && whySec.find('img').length < 3; i++) whySec = whySec.parent();
  const whyImgs = whySec.find('img').toArray();
  const whyTexts = whySec
    .find('p')
    .toArray()
    .map((x) => norm($(x).text()))
    .filter(Boolean);
  const whyChoose = whyImgs.slice(0, 3).map((im, i) => ({
    title: whyTexts[i * 2] || norm($(im).attr('alt')),
    text: whyTexts[i * 2 + 1] || '',
    icon: media(imgSrc($, im), $(im).attr('alt')),
  }));

  return { navGroups: groups, utility, footerLinks, social, disclaimerHtml, reviews, whyChoose, offerNote: legalNote, homeOfferPrice: offerPrice };
}

/* ----------------------------------------------------------------- clinic */
function extractClinic($, root, graph) {
  const lb = graph.find((x) => typeIs(x, 'LocalBusiness')) || {};
  const team = [];
  root.find('.ouw-carousel-team .swiper-slide, .swiper-slide').each((_, s) => {
    const $s = $(s);
    const name = norm($s.find('h3').first().text());
    if (!name || team.some((t) => t.name === name)) return;
    const img = $s.find('img').first();
    const photo = img.length ? media(imgSrc($, img[0]), img.attr('alt')) : null;
    const credential = norm($s.find('h3').first().next('span').text());
    // full bio lives in the hidden "see more" panel (first leaf div with long text)
    let bio = '';
    $s.find('div').each((_, d) => {
      const $d = $(d);
      if ($d.children().length === 0 && norm($d.text()).length > bio.length) bio = norm($d.text());
    });
    const education = $s
      .find('h6')
      .filter((_, h) => /education/i.test($(h).text()))
      .next('ul')
      .find('li')
      .toArray()
      .map((li) =>
        $(li)
          .children()
          .toArray()
          .map((x) => norm($(x).text()))
          .filter(Boolean)
          .join(' · '),
      );
    team.push({ name, credential, bio, education, photo });
  });

  const reviews = (lb.review || []).map((r) => ({ name: r.author?.name || '', text: decodeEntities(r.reviewBody || ''), rating: r.reviewRating?.ratingValue || null, source: r.publisher?.name || '' }));
  const reviewHeadline = norm(root.find('h3').filter((_, h) => /five-star reviews/i.test($(h).text())).first().text());
  const teamH = root.find('h2').filter((_, h) => /meet the team/i.test($(h).text())).first();
  const introP = teamH.length ? teamH.parent().find('p').filter((_, x) => norm($(x).text()).length > 60).first() : null;
  const intro = introP && introP.length ? inlineHtml($, introP[0]) : '';
  const welcome = norm(root.find('h2').filter((_, h) => /path to healing/i.test($(h).text())).first().text());

  const offerBox = root.find('*').filter((_, el) => $(el).children().length === 0 && /^\$\d+$/.test(norm($(el).text()))).first();
  const offerPrice = norm(offerBox.text()) || null;
  const offerLabel = offerPrice ? norm(root.find('*').filter((_, el) => $(el).children().length === 0 && /^Consult/.test(norm($(el).text()))).first().text()) : null;

  const emailA = root.find('a[href^="mailto:"]').first();
  let email = null;
  if (emailA.length) {
    try {
      email = decodeURIComponent(emailA.attr('href').slice(7));
    } catch {}
  }
  // primary services (h4 under "Pain Relief With State-Of-The-Art Care") + "Services That Go Beyond"
  const services = [];
  root.find('h4').each((_, h) => {
    const name = norm($(h).text());
    if (!name || /new patient offer/i.test(name)) return;
    const ps = $(h).nextAll('p').toArray().map((x) => norm($(x).text())).filter(Boolean);
    services.push({ name, tagline: ps[0] || '', description: ps[1] || '' });
  });
  const beyondH = root.find('h2').filter((_, h) => /services that go beyond/i.test($(h).text())).first();
  const beyondIntro = beyondH.length ? norm(beyondH.nextAll('p').first().text() || beyondH.parent().find('p').first().text()) : '';
  const additional = [];
  if (beyondH.length) {
    let sec = beyondH;
    for (let i = 0; i < 4 && sec.find('button').length === 0; i++) sec = sec.parent();
    sec.find('button').each((_, b) => {
      const name = norm($(b).text());
      const desc = norm($(b).next().text());
      if (name) additional.push({ name, description: desc });
    });
  }
  const photos = [];
  root.find('.wp-block-gallery img, .swiper img').each((_, im) => {
    if ($(im).closest('.ouw-carousel-team').length) return;
    const m = media(imgSrc($, im), $(im).attr('alt'));
    if (m && !photos.some((p) => p.source === m.source)) photos.push(m);
  });
  return {
    name: lb.name || null,
    telephone: lb.telephone || null,
    sameAs: lb.sameAs || [],
    email,
    team,
    reviews,
    reviewHeadline,
    intro,
    welcome,
    offerPrice,
    offerLabel,
    services,
    beyondIntro,
    additional,
    photos,
    reviewLinks: root
      .find('a[href*="g.page"], a[href*="/reviews"]')
      .toArray()
      .map((a) => ({ label: norm($(a).text()), href: $(a).attr('href') })),
  };
}

/* ---------------------------------------------------------------- clinics */
const DAYS = ['Sun', 'Mo', 'Tu', 'Wed', 'Th', 'Fri', 'Sat'];
const clinics = (locationsData || []).map((l) => {
  const p = new URL(l.permalink).pathname;
  const x = clinicExtras[p] || {};
  const hours = DAYS.map((d) => {
    const h = l.hours_formatted?.[d];
    return { day: d, closed: !h || h.closed, ranges: (h?.hours || []).map((r) => `${r.start_hours} – ${r.end_hours}`) };
  });
  return {
    slug: l.post_name,
    path: p,
    url: l.permalink,
    name: x.name || `HealthSource Chiropractic of ${decodeEntities(l.post_title)}`,
    title: decodeEntities(l.post_title),
    address: l.address,
    address2: l.address_2 || '',
    city: l.city,
    state: l.state,
    stateFull: l.state_full,
    zip: l.zip_code,
    fullAddress: l.full_address,
    lat: Number(l.latitude),
    lng: Number(l.longitude),
    phone: l.phone || x.telephone,
    email: x.email || null,
    directions: l.directions || l.google_business_profile || null,
    appointmentUrl: l.appointment_url,
    hours,
    crawled: !!clinicExtras[p],
    ...(clinicExtras[p] ? { details: x } : {}),
  };
});

/* ------------------------------------------------------------------ write */
await fs.mkdir(OUT, { recursive: true });
pages.sort((a, b) => a.path.localeCompare(b.path));
await fs.writeFile(path.join(OUT, 'pages.json'), JSON.stringify(pages));
await fs.writeFile(path.join(OUT, 'clinics.json'), JSON.stringify(clinics));
// compact list of every valid page path (used by src/proxy.ts to return real 404s for unknown URLs)
await fs.writeFile(path.join(OUT, 'routes.json'), JSON.stringify([...new Set([...pages.map((x) => x.path), '/service/', '/find-clinic/'])].sort()));
await fs.writeFile(path.join(OUT, 'site.json'), JSON.stringify(site, null, 2));
await fs.writeFile(path.join(ROOT, 'research/media-queue.json'), JSON.stringify([...mediaQueue.values()], null, 2));
await fs.writeFile(
  path.join(ROOT, 'research/content-inventory.json'),
  JSON.stringify({ generatedAt: new Date().toISOString(), pages: inventory, clinics: clinics.length, clinicsWithDetailPage: clinics.filter((c) => c.crawled).length }, null, 2),
);
const byType = pages.reduce((m, p) => ((m[p.type] = (m[p.type] || 0) + 1), m), {});
console.log('pages', pages.length, byType, 'clinics', clinics.length, 'media', mediaQueue.size, 'mapped', Object.keys(manifest).length);
