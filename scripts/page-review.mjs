#!/usr/bin/env node
/**
 * Visual + integrity review of given routes: desktop (1440) and mobile (390) full-page and section screenshots,
 * broken images, horizontal overflow, product-image fit and link inventory.
 * Usage: node scripts/page-review.mjs <outDir> /route/ [/route/ ...]
 */
import fs from 'node:fs';
import { chromium } from 'playwright';
const [out, ...routes] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const report = [];
for (const [tag, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 390, height: 844 }]]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  for (const r of routes) {
    await p.goto('http://localhost:3000' + r, { waitUntil: 'networkidle', timeout: 120000 });
    await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 500) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } scrollTo(0, 0); });
    await p.waitForLoadState('networkidle');
    await p.waitForTimeout(400);
    const info = await p.evaluate(() => {
      const W = document.documentElement.clientWidth;
      const broken = [...document.images].filter((i) => !(i.complete && i.naturalWidth > 0)).map((i) => i.src.slice(-60));
      const over = [...document.querySelectorAll('main *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > W + 1 && !e.closest('.cta,.svc-stack,.hero__media,.page-hero__media,.footer__wordmark,.story-card'); }).slice(0, 4).map((e) => e.className || e.tagName);
      const prods = [...document.querySelectorAll('.product')].map((pr) => { const img = pr.querySelector('img'); const box = pr.querySelector('.product__media').getBoundingClientRect(); return { name: pr.querySelector('.product__name')?.textContent, fit: getComputedStyle(img).objectFit, box: Math.round(box.width) + 'x' + Math.round(box.height), cardH: Math.round(pr.getBoundingClientRect().height) }; });
      const links = [...document.querySelectorAll('main a[href]')].map((a) => a.getAttribute('href'));
      const sections = [...document.querySelectorAll('.content-section')].map((s) => s.getAttribute('aria-label'));
      const blue = [...document.querySelectorAll('main a, main button')].filter((e) => { const m = getComputedStyle(e).backgroundColor.match(/\d+/g); return m && (m[3] === undefined || +m[3] > 0) && +m[2] > +m[0] + 20 && +m[2] > 60; }).length;
      return { broken, over, prods, links: [...new Set(links)].length, linkList: [...new Set(links)], sections, blue, h1: document.querySelectorAll('h1').length, scrollW: document.documentElement.scrollWidth, W };
    });
    report.push({ tag, route: r, errors: errs.splice(0), ...info });
    const name = `${tag}${r.replace(/\//g, '_')}`;
    await p.screenshot({ path: `${out}/${name}-top.png` });
    await p.screenshot({ path: `${out}/${name}-full.png`, fullPage: true });
    const prod = p.locator('.products').first();
    if (await prod.count()) { await prod.scrollIntoViewIfNeeded(); await p.waitForTimeout(300); await prod.screenshot({ path: `${out}/${name}-products.png` }); }
  }
  await ctx.close();
}
fs.writeFileSync(`${out}/report.json`, JSON.stringify(report, null, 1));
for (const r of report) console.log(`${r.tag} ${r.route}: h1=${r.h1} broken=${r.broken.length} overflow=${r.over.length ? r.over.join('|') : 'none'} scrollW=${r.scrollW}/${r.W} blueFills=${r.blue} links=${r.links} errors=${r.errors.length} sections=${r.sections.length}${r.prods.length ? ' products=' + JSON.stringify(r.prods) : ''}`);
await b.close();
