#!/usr/bin/env node
/**
 * Polite crawler for the public HealthSource Chiropractic sitemap.
 *
 * - Reads the Yoast sitemap index and every child sitemap.
 * - Only fetches URLs on www.healthsourcechiro.com (third-party domains are excluded).
 * - Respects robots.txt disallows (wp-json, wp-admin, feeds, search, ...).
 * - Sequential requests with a delay; raw HTML is cached in research/raw/pages
 *   so re-runs only fetch what is missing (pass --refresh to refetch everything).
 * - Writes research/crawl-log.json with status for every URL (incl. failures).
 *
 * Usage: node scripts/crawl.mjs [--refresh] [--delay=800]
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const HOST = 'www.healthsourcechiro.com';
const ORIGIN = `https://${HOST}`;
const RAW = path.join(ROOT, 'research/raw');
const PAGES = path.join(RAW, 'pages');
const SITEMAPS = path.join(RAW, 'sitemaps');
const UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36 (site-migration-crawler)';
const args = process.argv.slice(2);
const REFRESH = args.includes('--refresh');
const DELAY = Number((args.find((a) => a.startsWith('--delay=')) || '--delay=800').split('=')[1]);

const ROBOTS_DISALLOW = [/^\/wp-admin\//, /^\/wp-includes\//, /^\/wp-json\//, /\/feed\//, /\/comments\//, /\/trackback\//, /^\/\?s=/];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function cacheName(url) {
  const u = new URL(url);
  const slug = u.pathname.replace(/^\/|\/$/g, '').replace(/[^a-z0-9]+/gi, '_') || 'home';
  return `${slug.slice(0, 120)}_${crypto.createHash('md5').update(u.pathname).digest('hex').slice(0, 6)}.html`;
}

/** Fetch with polite back-off: honours Retry-After on 429/503 and retries with exponential delay. */
async function get(url, attempt = 0) {
  const res = await fetch(url, { headers: { 'user-agent': UA, accept: 'text/html,application/xml' }, redirect: 'follow' });
  if ((res.status === 429 || res.status === 503) && attempt < 5) {
    const ra = Number(res.headers.get('retry-after'));
    const wait = (Number.isFinite(ra) && ra > 0 ? ra * 1000 : 15000 * 2 ** attempt) + Math.random() * 2000;
    process.stdout.write(`  ${res.status} on ${url}, backing off ${Math.round(wait / 1000)}s\n`);
    await res.arrayBuffer().catch(() => {});
    await sleep(wait);
    return get(url, attempt + 1);
  }
  const body = await res.text();
  return { status: res.status, finalUrl: res.url, body };
}

function locs(xml) {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].trim());
}

async function main() {
  await fs.mkdir(PAGES, { recursive: true });
  await fs.mkdir(SITEMAPS, { recursive: true });

  const index = await get(`${ORIGIN}/sitemap_index.xml`);
  await fs.writeFile(path.join(SITEMAPS, 'sitemap_index.xml'), index.body);
  const childMaps = locs(index.body).filter((u) => new URL(u).host === HOST);

  /** @type {{url:string, sitemap:string}[]} */
  const targets = [];
  for (const sm of childMaps) {
    await sleep(DELAY);
    const r = await get(sm);
    const name = path.basename(new URL(sm).pathname);
    await fs.writeFile(path.join(SITEMAPS, name), r.body);
    for (const u of locs(r.body)) {
      const parsed = new URL(u);
      if (parsed.host !== HOST) continue; // third-party domains excluded
      if (/\.(jpe?g|png|webp|gif|svg|pdf)$/i.test(parsed.pathname)) continue; // image entries
      if (ROBOTS_DISALLOW.some((re) => re.test(parsed.pathname + parsed.search))) continue;
      targets.push({ url: parsed.href, sitemap: name });
    }
  }

  const seen = new Set();
  const log = [];
  let i = 0;
  for (const t of targets) {
    if (seen.has(t.url)) continue;
    seen.add(t.url);
    i++;
    const file = path.join(PAGES, cacheName(t.url));
    let cached = false;
    try {
      await fs.access(file);
      cached = !REFRESH;
    } catch {}
    if (cached) {
      log.push({ ...t, status: 200, file: path.relative(ROOT, file), cached: true });
      continue;
    }
    await sleep(DELAY);
    try {
      const r = await get(t.url);
      const ok = r.status >= 200 && r.status < 300;
      if (ok) await fs.writeFile(file, r.body);
      log.push({ ...t, status: r.status, finalUrl: r.finalUrl !== t.url ? r.finalUrl : undefined, file: ok ? path.relative(ROOT, file) : null });
      process.stdout.write(`[${i}/${targets.length}] ${r.status} ${t.url}\n`);
    } catch (err) {
      log.push({ ...t, status: 0, error: String(err), file: null });
      process.stdout.write(`[${i}/${targets.length}] ERR ${t.url} ${err}\n`);
    }
  }

  const summary = {
    crawledAt: new Date().toISOString(),
    origin: ORIGIN,
    sitemaps: childMaps,
    total: log.length,
    ok: log.filter((l) => l.status === 200).length,
    failed: log.filter((l) => l.status !== 200),
    pages: log,
  };
  await fs.writeFile(path.join(ROOT, 'research/crawl-log.json'), JSON.stringify(summary, null, 2));
  console.log(`done: ${summary.ok}/${summary.total} ok, ${summary.failed.length} failed`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
