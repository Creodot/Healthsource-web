#!/usr/bin/env node
/**
 * Behavioural checks with Playwright: keyboard menu, finder search, FAQ, reduced motion.
 * Usage: node scripts/interaction-check.mjs http://localhost:3000
 */
import { chromium } from 'playwright';

const base = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');
const browser = await chromium.launch();
const results = [];
const ok = (name, pass, info = '') => results.push(`${pass ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`);

// ---- keyboard menu (desktop + mobile)
for (const vp of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
  const page = await browser.newPage({ viewport: vp });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const tag = vp.width < 500 ? 'mobile' : 'desktop';
  // Tab: skip link -> logo -> menu toggle
  await page.keyboard.press('Tab');
  const skip = await page.evaluate(() => document.activeElement?.textContent?.trim());
  ok(`${tag}: first Tab focuses skip link`, skip === 'Skip to content', skip);
  let toggleFocused = false;
  for (let i = 0; i < 4 && !toggleFocused; i++) {
    await page.keyboard.press('Tab');
    toggleFocused = await page.evaluate(() => document.activeElement?.getAttribute('aria-controls') === 'site-menu');
  }
  ok(`${tag}: menu toggle reachable by keyboard`, toggleFocused);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  const expanded = await page.getAttribute('[aria-controls="site-menu"]', 'aria-expanded');
  const focusInPanel = await page.evaluate(() => !!document.activeElement?.closest('#site-menu'));
  ok(`${tag}: Enter opens menu (aria-expanded=true) and moves focus inside`, expanded === 'true' && focusInPanel);
  // tab through all items, focus must stay within toggle+panel
  let escaped = false;
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab');
    const inside = await page.evaluate(() => !!document.activeElement?.closest('#site-menu') || document.activeElement?.getAttribute('aria-controls') === 'site-menu');
    if (!inside) escaped = true;
  }
  ok(`${tag}: focus trapped in open menu`, !escaped);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(400);
  const closed = (await page.getAttribute('[aria-controls="site-menu"]', 'aria-expanded')) === 'false';
  const back = await page.evaluate(() => document.activeElement?.getAttribute('aria-controls') === 'site-menu');
  ok(`${tag}: Escape closes menu and returns focus to toggle`, closed && back);
  // open + click a link navigates and closes
  await page.click('[aria-controls="site-menu"]');
  await page.waitForTimeout(400);
  await page.click('#site-menu >> text=Find a Clinic');
  await page.waitForURL('**/find-clinic/', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
  const navClosed = (await page.getAttribute('[aria-controls="site-menu"]', 'aria-expanded')) === 'false';
  ok(`${tag}: menu link navigates and menu closes`, page.url().endsWith('/find-clinic/') && navClosed, page.url());
  await page.close();
}

// ---- clinic finder
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(base + '/find-clinic/', { waitUntil: 'networkidle' });
  const all = await page.locator('.cf-row').count();
  ok('finder: initial list renders', all > 0, `${all} cards (paged)`);
  const input = page.getByRole('combobox', { name: 'Location' });
  await input.fill('Bismarck');
  await input.press('Enter');
  await page.waitForTimeout(600);
  const names = await page.locator('.cf-row__name').allTextContents();
  ok('finder: city search', names.length >= 1 && names.every((n) => /bismarck/i.test(n)), names.join(', '));
  ok('finder: query synced to URL', page.url().includes('q=Bismarck'), page.url());
  await input.fill('55301');
  await input.press('Enter');
  await page.waitForTimeout(600);
  const zip = await page.locator('.cf-row__addr').first().textContent();
  ok('finder: exact ZIP match first', /55301/.test(zip || ''), zip?.replace(/\s+/g, ' '));
  await input.fill('55999');
  await input.press('Enter');
  await page.waitForTimeout(600);
  const status = await page.locator('.cf__status').textContent();
  const first = await page.locator('.cf-row__addr').first().textContent();
  ok('finder: ZIP without clinic -> approximate nearby', /approximate/i.test(status || '') && /, MN/.test(first || ''), `${status} | ${first?.replace(/\s+/g, ' ')}`);
  await input.fill('zzzz-nowhere');
  await input.press('Enter');
  await page.waitForTimeout(600);
  ok('finder: no-result message', (await page.locator('.notice[role="alert"]').count()) === 1);
  await page.getByRole('button', { name: 'Clear search' }).click();
  await input.fill('Texas');
  await input.press('Enter');
  await page.waitForTimeout(600);
  const tx = await page.locator('.cf-row__addr').allTextContents();
  ok('finder: state search via the single location field', tx.length > 0 && tx.every((t) => /, TX/.test(t)), `${tx.length} TX clinics`);
  const book = await page.locator('.cf-row a', { hasText: 'Book appointment' }).first().getAttribute('href');
  ok('finder: booking link is official scheduler', /^https:\/\/www\.healthsourcechiro\.com\/location\/[^/]+\/schedule-appointment\/$/.test(book || ''), book);
  // geolocation
  const ctx = await browser.newContext({ geolocation: { latitude: 44.98, longitude: -93.27 }, permissions: ['geolocation'] });
  const gp = await ctx.newPage();
  await gp.goto(base + '/find-clinic/', { waitUntil: 'networkidle' });
  await gp.getByRole('combobox', { name: 'Location' }).click();
  await gp.getByRole('option', { name: 'Use my current location' }).click();
  await gp.waitForTimeout(800);
  const dist = await gp.locator('.cf-row__dist').first().textContent();
  const near = await gp.locator('.cf-row__addr').first().textContent();
  ok('finder: use my location sorts by distance', /\d mi/.test(dist || '') && /, MN/.test(near || ''), `${dist} | ${near?.replace(/\s+/g, ' ')}`);
  await ctx.close();
  await page.close();
}

// ---- FAQ + reduced motion + deep links
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  await page.goto(base + '/', { waitUntil: 'networkidle' });
  const summary = page.locator('.faq-item summary').first();
  await summary.focus();
  await page.keyboard.press('Enter');
  const open = await page.locator('.faq-item').first().getAttribute('open');
  ok('faq: keyboard toggles answer', open !== null);
  const anim = await page.evaluate(() => getComputedStyle(document.querySelector('.hero__media img')).animationDuration);
  ok('reduced motion: animations neutralised', anim === '0.001ms' || anim === '1e-06s', anim);
  const pos = await page.evaluate(() => getComputedStyle(document.querySelector('.svc-card')).position);
  ok('reduced motion: sticky stacking disabled', pos === 'relative', pos);
  const h1s = await page.locator('h1').count();
  ok('home: exactly one h1', h1s === 1, String(h1s));
  for (const p of ['/location/bismarck/', '/service/laser-therapy/', '/blog/do-i-have-a-herniated-disc/', '/privacy-policy/', '/pain-injuries/spinal-pain/back-pain/']) {
    const r = await page.goto(base + p, { waitUntil: 'domcontentloaded' });
    const n = await page.locator('h1').count();
    ok(`route ${p}`, r?.status() === 200 && n === 1, `status ${r?.status()}, h1=${n}`);
  }
  await page.close();
}

console.log(results.join('\n'));
await browser.close();
process.exit(results.some((r) => r.startsWith('FAIL')) ? 1 : 0);
