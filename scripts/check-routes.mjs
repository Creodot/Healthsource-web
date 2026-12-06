#!/usr/bin/env node
/**
 * Verifies the built site: every crawled source path has a working route, and every
 * internal link found on those pages resolves (HTTP 200).
 * Usage: node scripts/check-routes.mjs http://localhost:3100
 * Writes research/route-check.json
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const base = (process.argv[2] || 'http://localhost:3100').replace(/\/$/, '');
const crawl = JSON.parse(await fs.readFile(path.join(ROOT, 'research/crawl-log.json'), 'utf8'));

const sourcePaths = [...new Set(crawl.pages.filter((p) => p.status === 200).map((p) => new URL(p.url).pathname))];
const extra = ['/service/', '/sitemap.xml', '/robots.txt'];
const status = new Map();
const linksFrom = new Map();

async function check(p, collect) {
  if (status.has(p) && !collect) return status.get(p);
  try {
    const res = await fetch(base + p, { redirect: 'manual' });
    status.set(p, res.status);
    if (collect && res.status === 200 && (res.headers.get('content-type') || '').includes('text/html')) {
      const html = await res.text();
      const hrefs = [...html.matchAll(/href="(\/[^"#?]*)(?:[?#][^"]*)?"/g)].map((m) => m[1]).filter((h) => !h.startsWith('/_next') && !h.startsWith('/media/') && !h.startsWith('/brand/'));
      linksFrom.set(p, [...new Set(hrefs)]);
    } else await res.arrayBuffer().catch(() => {});
    return res.status;
  } catch (e) {
    status.set(p, 'ERR ' + e.message);
    return status.get(p);
  }
}

// 1) every source page + extras, collecting links (small concurrency)
const queue = [...sourcePaths, ...extra];
async function worker() {
  while (queue.length) await check(queue.shift(), true);
}
await Promise.all(Array.from({ length: 6 }, worker));

// 2) every internal link discovered
const links = new Set([...linksFrom.values()].flat());
const toCheck = [...links].filter((l) => !status.has(l));
async function worker2() {
  while (toCheck.length) await check(toCheck.shift(), false);
}
await Promise.all(Array.from({ length: 6 }, worker2));

const brokenSource = sourcePaths.filter((p) => status.get(p) !== 200).map((p) => ({ path: p, status: status.get(p) }));
const brokenLinks = [];
for (const [from, hrefs] of linksFrom) for (const h of hrefs) if (status.get(h) !== 200 && status.get(h) !== 308) brokenLinks.push({ from, href: h, status: status.get(h) });

const report = {
  checkedAt: new Date().toISOString(),
  base,
  sourcePaths: sourcePaths.length,
  sourceOk: sourcePaths.length - brokenSource.length,
  internalLinks: links.size,
  brokenSource,
  brokenLinks,
};
await fs.writeFile(path.join(ROOT, 'research/route-check.json'), JSON.stringify(report, null, 2));
console.log(`source routes: ${report.sourceOk}/${report.sourcePaths} OK; internal links checked: ${links.size}; broken links: ${brokenLinks.length}`);
if (brokenSource.length) console.log('broken source routes:', brokenSource.slice(0, 20));
if (brokenLinks.length) console.log('broken links:', brokenLinks.slice(0, 20));
process.exit(brokenSource.length || brokenLinks.length ? 1 : 0);
