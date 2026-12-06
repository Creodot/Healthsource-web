#!/usr/bin/env node
/**
 * Homepage hero search ("What?" service + "Where?" location) → clinic finder hand-off.
 * Verifies filters arrive and are applied, validation states, keyboard use and official booking links.
 * All non-local requests are blocked, so nothing is ever submitted to a third party.
 * Usage: node scripts/hero-search-check.mjs http://localhost:3000
 */
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const shots = process.argv[3] || '/tmp/hs-hero-booking-review';
const clinics = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/content/clinics.json'), 'utf8'));
const lists = (slug, label) => {
  const d = clinics.find((c) => c.slug === slug)?.details;
  return [...(d?.services || []), ...(d?.additional || [])].some((s) => s.name === label);
};
const OFFICIAL_BOOKING = /^https:\/\/www\.healthsourcechiro\.com\/location\/[a-z0-9-]+\/schedule-appointment\/$/;

const b = await chromium.launch();
const results = [];
const ok = (n, p, i = '') => results.push(`${p ? 'PASS' : 'FAIL'}  ${n}${i ? ' — ' + i : ''}`);
const external = [];

for (const [label, vp] of [['desktop', { width: 1440, height: 900 }], ['mobile', { width: 375, height: 812 }]]) {
  const ctx = await b.newContext({ viewport: vp, isMobile: vp.width < 500, hasTouch: vp.width < 500 });
  await ctx.route(/^https?:\/\/(?!localhost|127\.0\.0\.1)/, (r) => {
    external.push(r.request().url());
    return r.abort();
  });
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  const what = () => p.getByRole('combobox', { name: 'What?' });
  const where = () => p.getByRole('combobox', { name: 'Where?' });
  const home = async () => {
    await p.goto(base + '/', { waitUntil: 'networkidle' });
    await p.locator('.hero-search').scrollIntoViewIfNeeded();
  };
  const errText = () => p.locator('.hero-search__error').textContent();

  await home();
  ok(`${label}: hero has search form, old two buttons removed`, (await p.locator('.hero-search').count()) === 1 && (await p.locator('section.hero .hero__buttons').count()) === 0);
  ok(`${label}: headline kept; avatars + supporting paragraph removed`, /Live Life/.test(await p.locator('#hero-title').textContent()) && (await p.locator('section.hero .hero__avatars, section.hero .hero__side').count()) === 0 && !/Whether you’re seeking relief/.test(await p.locator('section.hero').textContent()));

  // blank
  await p.getByRole('button', { name: 'Search' }).click();
  await p.waitForTimeout(200);
  ok(`${label}: blank submit → inline error, no navigation`, p.url() === base + '/' && /city, state or ZIP/.test(await errText()) && (await where().getAttribute('aria-invalid')) === 'true', await errText());
  ok(`${label}: focus moved to the field needing input`, await where().evaluate((el) => el === document.activeElement));

  // invalid service
  await what().fill('Reflexology');
  await where().fill('MN');
  await p.getByRole('button', { name: 'Search' }).click();
  await p.waitForTimeout(200);
  ok(`${label}: unknown service → inline error (not silently dropped)`, p.url() === base + '/' && /isn’t a service our clinics list/.test(await errText()));

  // no-match location
  await what().fill('');
  await where().fill('Zzzzville');
  await where().press('Enter');
  await p.waitForTimeout(200);
  ok(`${label}: location with no clinics → inline error`, p.url() === base + '/' && /No HealthSource clinic matches “Zzzzville”/.test(await errText()));
  await p.screenshot({ path: `${shots}/${label}-error-nomatch.png` });

  // simple location search
  await where().fill('Bismarck');
  await where().press('Enter');
  await p.waitForURL('**/find-clinic/?q=Bismarck', { timeout: 15000 });
  await p.waitForSelector('.cf-row');
  const names = await p.locator('.cf-row__name').allTextContents();
  const book = await p.locator('.cf-row a', { hasText: 'Book appointment' }).first().getAttribute('href');
  ok(`${label}: “Bismarck” arrives at finder pre-filled and filtered`, names.length === 1 && /Bismarck/.test(names[0]) && (await p.getByRole('combobox', { name: 'Location' }).inputValue()) === 'Bismarck', names.join(', '));
  ok(`${label}: booking link is the clinic’s official scheduler`, OFFICIAL_BOOKING.test(book || '') && /\/bismarck\//.test(book), book);

  // service + state via keyboard suggestions
  await home();
  await what().click();
  await what().type('lase');
  await what().press('ArrowDown');
  await what().press('Enter');
  ok(`${label}: keyboard picks “Laser Therapy” suggestion`, (await what().inputValue()) === 'Laser Therapy');
  await where().click();
  await where().type('Minneso');
  await p.waitForTimeout(150);
  const opts = await p.locator('.hero-search__list:not([hidden]) [role=option]').allTextContents();
  await where().press('ArrowDown');
  await where().press('Enter');
  ok(`${label}: “Where?” suggests real places`, opts.some((o) => /^Minnesota/.test(o)) && (await where().inputValue()) === 'Minnesota', opts.join(' | '));
  await p.screenshot({ path: `${shots}/${label}-filled.png` });
  await where().press('Enter');
  await p.waitForURL(/\/find-clinic\/\?/, { timeout: 15000 });
  await p.waitForSelector('.cf-row');
  const u = new URL(p.url());
  const cards = await p.locator('.cf-row').evaluateAll((els) => els.map((e) => ({ href: e.querySelector('.cf-row__name a').getAttribute('href'), addr: e.querySelector('address').textContent })));
  const slugs = cards.map((c) => c.href.split('/').filter(Boolean).pop());
  const expected = clinics.filter((c) => c.state === 'MN' && lists(c.slug, 'Laser Therapy')).length;
  ok(`${label}: service + location params arrive`, u.searchParams.get('service') === 'laser-therapy' && u.searchParams.get('q') === 'Minnesota', u.search);
  ok(`${label}: finder service control reflects the filter`, (await p.getByLabel('Service', { exact: true }).inputValue()) === 'laser-therapy');
  ok(`${label}: every result is in MN and lists Laser Therapy (matches data: ${expected})`, cards.length === Math.min(expected, 20) && cards.every((c) => /, MN /.test(c.addr)) && slugs.every((s) => lists(s, 'Laser Therapy')), `${cards.length} shown`);
  ok(`${label}: status explains the service filter`, /listing Laser Therapy/.test(await p.locator('.cf__head').textContent()), await p.locator('.cf__head').textContent());
  await p.screenshot({ path: `${shots}/${label}-finder-results.png` });

  // ZIP with no clinic → approximate
  await home();
  await where().fill('55999');
  await where().press('Enter');
  await p.waitForURL('**/find-clinic/?q=55999', { timeout: 15000 });
  await p.waitForSelector('.cf-row');
  ok(`${label}: ZIP without a clinic → approximate nearby results`, /approximate/.test(await p.locator('.cf__status').textContent()));

  // finder: unknown service param reported; zero-match service offers to clear it
  await p.goto(base + '/find-clinic/?service=bogus&q=MN', { waitUntil: 'networkidle' });
  ok(`${label}: unknown service param is reported`, /isn’t listed by any clinic/.test(await p.locator('.notice').first().textContent()));
  const none = clinics.find((s) => !clinics.some((c) => c.state === s.state && lists(c.slug, 'Acupuncture')));
  await p.goto(base + `/find-clinic/?service=acupuncture&q=${encodeURIComponent(none.stateFull)}`, { waitUntil: 'networkidle' });
  const empty = await p.locator('.notice[role="alert"]').textContent();
  ok(`${label}: service with no clinics in a state → clear empty state`, /list Acupuncture/.test(empty) && (await p.getByRole('button', { name: 'Show all services' }).count()) === 1, empty);
  await p.getByRole('button', { name: 'Show all services' }).click();
  await p.waitForTimeout(300);
  ok(`${label}: “Show all services” clears only the service filter`, (await p.locator('.cf-row').count()) > 0 && !new URL(p.url()).searchParams.has('service') && new URL(p.url()).searchParams.get('q') === none.stateFull);
  ok(`${label}: no page errors`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}
ok('no requests left the local site during tests (map tiles excluded, and aborted)', external.filter((x) => !/fonts\.(googleapis|gstatic)|tile\.openstreetmap\.org/.test(x)).length === 0, [...new Set(external)].slice(0, 3).join(', '));
console.log(results.join('\n'));
await b.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
