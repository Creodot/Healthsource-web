#!/usr/bin/env node
/**
 * Clinic results page (/find-clinic/) + shared finder on /schedule-appointment/.
 * Only OpenStreetMap tile requests may leave the local site; nothing is ever submitted to a scheduler.
 * Usage: node scripts/finder-check.mjs http://localhost:3000 [screenshotDir]
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const shots = process.argv[3] || '/tmp/hs-results-review';
const clinics = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/clinics.json'), 'utf8'));
const bySlug = new Map(clinics.map((c) => [c.slug, c]));
const photoUse = new Map();
for (const c of clinics) for (const src of new Set((c.details?.photos || []).map((p) => p.src))) photoUse.set(src, (photoUse.get(src) || 0) + 1);
const OFFICIAL = /^https:\/\/www\.healthsourcechiro\.com\/location\/([a-z0-9-]+)\/schedule-appointment\/$/;
const TILE = /^https:\/\/tile\.openstreetmap\.org\//;

const b = await chromium.launch();
const results = [];
const ok = (n, p, i = '') => results.push(`${p ? 'PASS' : 'FAIL'}  ${n}${i ? ' — ' + i : ''}`);
const external = [];

async function context(vp, { blockTiles = false } = {}) {
  const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => {
    const u = r.request().url();
    if (TILE.test(u) && !blockTiles) return r.continue();
    if (!TILE.test(u)) external.push(u);
    return r.abort();
  });
  return ctx;
}
const rowsInfo = (p) =>
  p.locator('.cf-row').evaluateAll((els) =>
    els.map((e) => ({
      slug: e.id.replace('clinic-', ''),
      img: e.querySelector('.cf-row__media img:not([src*="HS-mark"])')?.getAttribute('src') || null,
      placeholder: !!e.querySelector('.cf-row__placeholder'),
      book: e.querySelector('.cf-row__book')?.getAttribute('href'),
      details: e.querySelector('.cf-row__name a')?.getAttribute('href'),
    })),
  );

// ------------------------------------------------------------------ desktop
{
  const ctx = await context({ width: 1440, height: 900 });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(base + '/find-clinic/?q=MN', { waitUntil: 'networkidle' });
  await p.waitForSelector('.leaflet-tile-loaded', { timeout: 20000 }).catch(() => {});
  const top = await p.evaluate(() => ({
    navBg: getComputedStyle(document.querySelector('.site-nav')).backgroundColor,
    hero: document.querySelectorAll('.page-hero, .hero').length,
    firstRowTop: document.querySelector('.cf-row')?.getBoundingClientRect().top,
    mapRect: document.querySelector('.cf__map').getBoundingClientRect().toJSON(),
    listW: document.querySelector('.cf__list').getBoundingClientRect().width,
  }));
  ok('desktop: white bar at the top, no dark hero', top.navBg === 'rgb(255, 255, 255)' && top.hero === 0, top.navBg);
  ok('desktop: first result visible without scrolling', top.firstRowTop > 0 && top.firstRowTop < 600, `${Math.round(top.firstRowTop)}px`);
  ok('desktop: ~58/42 list + map split', Math.abs(top.listW / (top.listW + top.mapRect.width) - 0.58) < 0.03, `${Math.round(top.listW)} / ${Math.round(top.mapRect.width)}`);
  const tiles = await p.locator('.leaflet-tile-loaded').count();
  const attribution = await p.locator('.leaflet-control-attribution').textContent();
  ok('desktop: real map tiles load with OpenStreetMap attribution', tiles > 0 && /OpenStreetMap/.test(attribution || ''), `${tiles} tiles`);
  const count = await p.locator('.cf-row').count();
  const pinCount = await p.locator('.leaflet-marker-icon').count();
  ok('desktop: one pin per result (22 MN clinics)', pinCount === 22 && count === 20, `${pinCount} pins, ${count} rows (page 1)`);

  // list → map
  await p.locator('.cf-row').nth(2).hover();
  await p.waitForTimeout(250);
  const active = await p.evaluate(() => document.querySelector('.map-pin.is-active')?.textContent);
  ok('desktop: hovering row 3 highlights pin 3', active === '3', `active pin ${active}`);
  // map → list
  await p.locator('.leaflet-marker-icon', { has: p.locator('.map-pin', { hasText: /^7$/ }) }).click({ force: true });
  await p.waitForTimeout(900);
  const picked = await p.evaluate(() => {
    const row = document.querySelector('.cf-row[data-active="true"]');
    const r = row?.getBoundingClientRect();
    return { idx: row ? [...document.querySelectorAll('.cf-row')].indexOf(row) + 1 : 0, visible: r ? r.top >= 0 && r.bottom <= innerHeight : false };
  });
  ok('desktop: clicking pin 7 selects + scrolls to row 7', picked.idx === 7 && picked.visible, JSON.stringify(picked));
  // keyboard access to pins
  ok('desktop: map pins are keyboard-focusable', (await p.locator('.leaflet-marker-icon[tabindex="0"]').count()) === 22);
  await p.screenshot({ path: `${shots}/check-desktop-mn.png` });

  // rows: booking + images
  const rows = await rowsInfo(p);
  ok('desktop: every Book link is that clinic’s official scheduler', rows.every((r) => OFFICIAL.exec(r.book || '')?.[1] === r.slug && bySlug.get(r.slug)?.appointmentUrl === r.book), `${rows.length} rows`);
  ok('desktop: details links go to the clinic page', rows.every((r) => r.details === `/location/${r.slug}/`));
  const all = await p.goto(base + '/find-clinic/', { waitUntil: 'networkidle' }).then(() => p.getByRole('button', { name: /Show more clinics/ }));
  while (await all.count()) {
    await all.click();
    await p.waitForTimeout(150);
  }
  const every = await rowsInfo(p);
  const badImg = every.filter((r) => {
    if (!r.img) return !r.placeholder;
    const d = bySlug.get(r.slug)?.details || {};
    const decoded = decodeURIComponent((r.img.match(/[?&]url=([^&]+)/) || [])[1] || r.img);
    const own = (d.photos || []).some((ph) => ph.src === decoded && photoUse.get(ph.src) === 1) || (d.team || []).some((t) => t.photo?.src === decoded);
    return !own;
  });
  ok(`desktop: all ${every.length} listing images are the clinic’s own photo or doctor (else branded placeholder)`, every.length === 144 && badImg.length === 0, `${every.filter((r) => r.img).length} photos, ${every.filter((r) => r.placeholder).length} placeholders, bad: ${badImg.map((r) => r.slug).join(',')}`);
  ok('desktop: all 144 booking links official', every.every((r) => OFFICIAL.exec(r.book || '')?.[1] === r.slug));

  // single location field: dropdown with "Use my current location" + real place suggestions (keyboard)
  await p.goto(base + '/find-clinic/', { waitUntil: 'networkidle' });
  ok('desktop: no separate State or Open-today controls', (await p.getByLabel('State', { exact: true }).count()) === 0 && (await p.getByRole('button', { name: 'Open today' }).count()) === 0);
  const loc = p.getByRole('combobox', { name: 'Location' });
  await loc.focus();
  await p.waitForTimeout(150);
  const firstOpt = await p.getByRole('option').first().textContent();
  ok('desktop: focusing Location shows “Use my current location” option', (await loc.getAttribute('aria-expanded')) === 'true' && /Use my current location/.test(firstOpt), firstOpt);
  const above = await p.evaluate(() => { const o = document.querySelector('.cf__loc-opt'); const r = o.getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.cf__loc-opt') === o; });
  ok('desktop: location dropdown layers above the map/results', above);
  await loc.type('Minne');
  await p.waitForTimeout(150);
  const opts = await p.getByRole('option').allTextContents();
  await loc.press('ArrowDown');
  await loc.press('ArrowDown');
  const activeId = await loc.getAttribute('aria-activedescendant');
  await loc.press('Enter');
  await p.waitForURL(/q=Minnesota/, { timeout: 10000 });
  const mnRows = await rowsInfo(p);
  ok('desktop: keyboard picks “Minnesota” suggestion and searches', opts.some((o) => /^Minnesota/.test(o)) && !!activeId && mnRows.length === 20 && mnRows.every((r) => bySlug.get(r.slug).state === 'MN'), opts.join(' | '));
  await loc.focus();
  await loc.press('Escape');
  ok('desktop: Escape closes the location dropdown', (await loc.getAttribute('aria-expanded')) === 'false');
  await p.keyboard.press('Tab');
  const t1 = await p.evaluate(() => document.activeElement?.id || document.activeElement?.textContent?.trim());
  await p.keyboard.press('Tab');
  const t2 = await p.evaluate(() => document.activeElement?.textContent?.trim());
  ok('desktop: Tab order Location → Service → Search', /svc/.test(t1 || '') && t2 === 'Search', `${t1} → ${t2}`);
  const goBg = await p.evaluate(() => getComputedStyle(document.querySelector('.cf__go')).backgroundColor);
  ok('desktop: Search button is brand red #EB0045 (all filled buttons red)', goBg === 'rgb(235, 0, 69)', goBg);

  // published hours: today line + exact weekly hours, split shifts kept
  const dayKeys = ['Sun', 'Mo', 'Tu', 'Wed', 'Th', 'Fri', 'Sat'];
  const dayNames = { Sun: 'Sunday', Mo: 'Monday', Tu: 'Tuesday', Wed: 'Wednesday', Th: 'Thursday', Fri: 'Friday', Sat: 'Saturday' };
  const todayIdx = await p.evaluate(() => new Date().getDay());
  let hoursOk = true;
  let hoursInfo = '';
  for (const r of mnRows.slice(0, 6)) {
    const row = p.locator(`#clinic-${r.slug}`);
    await row.locator('.cf-hours summary').click();
    const week = await row.locator('.cf-hours__week > div').evaluateAll((els) => els.map((e) => [e.querySelector('dt').textContent, e.querySelector('dd').textContent]));
    const todayLine = await row.locator('.cf-hours summary .open-pill').textContent();
    const c = bySlug.get(r.slug);
    const expectWeek = ['Mo', 'Tu', 'Wed', 'Th', 'Fri', 'Sat', 'Sun'].map((d) => { const h = c.hours.find((x) => x.day === d); return [dayNames[d], h.closed || !h.ranges.length ? 'Closed' : h.ranges.join(', ')]; });
    const th = c.hours.find((x) => x.day === dayKeys[todayIdx]);
    const expectToday = `Today: ${th.closed ? 'Closed' : th.ranges.join(', ')}`;
    if (JSON.stringify(week) !== JSON.stringify(expectWeek) || todayLine !== expectToday) {
      hoursOk = false;
      hoursInfo = `${r.slug}: ${JSON.stringify(week)} vs ${JSON.stringify(expectWeek)} / ${todayLine} vs ${expectToday}`;
    }
  }
  ok('desktop: listing hours match published data exactly (today + full week, split shifts)', hoursOk, hoursInfo || '6 clinics checked');
  await p.goto(base + '/find-clinic/?q=Naperville', { waitUntil: 'networkidle' });
  ok('desktop: clinic with no published hours says to call (no invented hours)', /Hours not published — call the clinic/.test(await p.locator('.cf-row').first().textContent()));

  // legacy ?state= links map into the visible location field (no hidden stale filter)
  await p.goto(base + '/find-clinic/?state=TX&open=today', { waitUntil: 'networkidle' });
  await p.waitForTimeout(400);
  const txRows = await rowsInfo(p);
  const u = new URL(p.url());
  ok('desktop: legacy state/open params → “Texas” in the location field, params cleaned', (await loc.inputValue()) === 'Texas' && u.searchParams.get('q') === 'Texas' && !u.searchParams.has('state') && !u.searchParams.has('open') && txRows.every((r) => bySlug.get(r.slug).state === 'TX'), u.search);

  // empty + clear
  await p.goto(base + '/find-clinic/?q=Zzzzville', { waitUntil: 'networkidle' });
  const empty = await p.locator('.notice[role="alert"]').textContent();
  await p.getByRole('button', { name: 'Clear search' }).click();
  await p.waitForTimeout(300);
  ok('desktop: no-results message, then Clear search restores every clinic', /No clinics match “Zzzzville”/.test(empty) && /^144 clinics/.test(await p.locator('.cf__count').textContent()) && new URL(p.url()).search === '');

  // service param (hero hand-off)
  await p.goto(base + '/find-clinic/?q=Minnesota&service=laser-therapy', { waitUntil: 'networkidle' });
  const svcRows = await rowsInfo(p);
  ok('desktop: service + q params arrive and filter accurately', (await p.getByLabel('Service', { exact: true }).inputValue()) === 'laser-therapy' && svcRows.length === 12 && svcRows.every((r) => [...bySlug.get(r.slug).details.services, ...bySlug.get(r.slug).details.additional].some((s) => s.name === 'Laser Therapy')), `${svcRows.length}`);
  ok('desktop: no page errors', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// ------------------------------------------------------------------ geolocation via the dropdown option
for (const [name, opts] of [
  ['granted', { geolocation: { latitude: 44.98, longitude: -93.27 }, permissions: ['geolocation'] }],
  ['denied', { permissions: [] }],
]) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, ...opts });
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => (TILE.test(r.request().url()) ? r.continue() : (external.push(r.request().url()), r.abort())));
  const p = await ctx.newPage();
  await p.goto(base + '/find-clinic/?q=Texas', { waitUntil: 'networkidle' });
  const asked = await p.evaluate(() => { let n = 0; const orig = navigator.geolocation.getCurrentPosition.bind(navigator.geolocation); navigator.geolocation.getCurrentPosition = (...a) => { n++; window.__geoCalls = n; return orig(...a); }; return true; });
  await p.getByRole('combobox', { name: 'Location' }).click();
  ok(`geolocation ${name}: not requested just by opening the dropdown`, asked && !(await p.evaluate(() => window.__geoCalls)));
  await p.getByRole('option', { name: 'Use my current location' }).click();
  await p.waitForTimeout(900);
  const status = await p.locator('.cf__status').textContent();
  if (name === 'granted') {
    const d = await p.locator('.cf-row__dist').allTextContents();
    const nums = d.map((x) => parseFloat(x.replace(/[^\d.]/g, '')));
    ok('geolocation granted: nearest first with distances, location query cleared', /nearest to you/.test(status) && nums.length > 0 && nums.every((n, i) => i === 0 || n >= nums[i - 1]) && !new URL(p.url()).searchParams.has('q'), `${status} | ${d.slice(0, 3).join(', ')}`);
  } else {
    ok('geolocation denied: clear message, results kept', /permission was denied/i.test(status) && (await p.locator('.cf-row').count()) > 0, status);
  }
  await ctx.close();
}

// ------------------------------------------------------------------ mobile
{
  const ctx = await context({ width: 375, height: 812 });
  const p = await ctx.newPage();
  await p.goto(base + '/find-clinic/?q=MN', { waitUntil: 'networkidle' });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  ok('mobile: no sideways overflow', overflow <= 1, `${overflow}px`);
  ok('mobile: list shown, map hidden by default', (await p.locator('.cf__list').isVisible()) && !(await p.locator('.cf__map').isVisible()));
  const mapBtn = p.getByRole('button', { name: 'Map', exact: true });
  await mapBtn.click();
  await p.waitForSelector('.leaflet-tile-loaded', { timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(600);
  const zoom = await p.evaluate(() => document.querySelectorAll('.leaflet-marker-icon').length);
  ok('mobile: Map toggle shows the real map (aria-pressed)', (await mapBtn.getAttribute('aria-pressed')) === 'true' && (await p.locator('.cf__map').isVisible()) && !(await p.locator('.cf__list').isVisible()) && (await p.locator('.leaflet-tile-loaded').count()) > 0, `${zoom} pins`);
  const inView = await p.evaluate(() => [...document.querySelectorAll('.leaflet-marker-icon')].filter((m) => { const r = m.getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight && r.left >= 0 && r.right <= innerWidth; }).length);
  ok('mobile: map fits the results when opened', inView >= 18, `${inView}/22 pins on screen`);
  await p.screenshot({ path: `${shots}/check-mobile-map.png` });
  await p.locator('.leaflet-marker-icon', { has: p.locator('.map-pin', { hasText: /^2$/ }) }).click({ force: true });
  await p.waitForTimeout(800);
  ok('mobile: picking a pin returns to the list at that clinic', (await p.getByRole('button', { name: 'List', exact: true }).getAttribute('aria-pressed')) === 'true' && (await p.locator('.cf-row[data-active="true"]').count()) === 1);
  await ctx.close();
}

// ------------------------------------------------------------------ tile failure
{
  const ctx = await context({ width: 1440, height: 900 }, { blockTiles: true });
  const p = await ctx.newPage();
  await p.goto(base + '/find-clinic/?q=MN', { waitUntil: 'networkidle' });
  await p.waitForTimeout(1500);
  ok('tiles blocked: honest fallback message, list still usable', (await p.locator('.clinic-map__fallback').isVisible()) && (await p.locator('.cf-row').count()) === 20);
  await p.screenshot({ path: `${shots}/check-tiles-failed.png` });
  await ctx.close();
}

// ------------------------------------------------------------------ schedule-appointment uses the same finder
{
  const ctx = await context({ width: 1440, height: 900 });
  const p = await ctx.newPage();
  await p.goto(base + '/schedule-appointment/', { waitUntil: 'networkidle' });
  const h = await p.evaluate(() => ({ h1: document.querySelectorAll('h1').length, h2: [...document.querySelectorAll('h2')].some((x) => x.textContent === 'Choose your clinic') }));
  const rows = await rowsInfo(p);
  ok('schedule-appointment: finder renders (one h1, “Choose your clinic” h2) with official booking links', h.h1 === 1 && h.h2 && rows.length === 20 && rows.every((r) => OFFICIAL.test(r.book || '')));
  await ctx.close();
}

ok('no non-tile requests left the local site', external.filter((x) => !/fonts\.(googleapis|gstatic)/.test(x)).length === 0, [...new Set(external)].slice(0, 3).join(', '));
console.log(results.join('\n'));
await b.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
